"""Score finished games and write them to Postgres. Safe to repeat: each season is replaced in one transaction."""
from __future__ import annotations

import json
from pathlib import Path
from urllib.parse import urlparse

import numpy as np
import pandas as pd

from . import calculator
from .plays import FEATURES
from .season import season_habits, team_seasons
from .tells import find_tells
from .train import entropy, predict_season, surprisal

SCHEMA = Path(__file__).resolve().parents[2] / "db" / "schema.sql"
LOCAL = {"localhost", "127.0.0.1", "::1"}


def check_target(url: str, allow_remote: bool) -> str:
    if not url.startswith(("postgresql://", "postgres://")):
        raise SystemExit('DATABASE_URL must start with postgresql:// (remove any "psql" command or quotes around it).')
    host = urlparse(url).hostname or ""
    if host not in LOCAL and not allow_remote:
        raise SystemExit(f"DATABASE_URL points at {host}, not this computer. Add --allow-remote if you mean it.")
    return host


def finished(raw: pd.DataFrame) -> set[str]:
    return set(raw.loc[raw.desc.str.contains("END GAME", na=False), "game_id"])


def score(calls: pd.DataFrame, seasons) -> pd.DataFrame:
    parts = []
    for s in seasons:
        d = calls[calls.season == s].copy()
        d["p"] = predict_season(calls, s, FEATURES)
        parts.append(d)
    d = pd.concat(parts, ignore_index=True)
    d["surprise"] = surprisal(d.is_pass, d.p)
    d["expected_surprise"] = entropy(d.p)
    d["guessed"] = ((d.p >= 0.5) == (d.is_pass == 1)).astype(float)
    d["expected_guessed"] = np.maximum(d.p, 1 - d.p)
    return d


def team_games(d: pd.DataFrame) -> pd.DataFrame:
    t = d.groupby(["season", "game_id", "posteam"]).agg(
        calls=("p", "size"), guessed=("guessed", "mean"), expected_guessed=("expected_guessed", "mean"),
        surprise=("surprise", "mean")).reset_index()
    t["predictability"] = (100 * t.surprise.rank(ascending=False, pct=True, method="average")).round().astype(int)
    return t


def _copy(cur, table, columns, rows):
    cols = ", ".join(f'"{c}"' for c in columns)
    with cur.copy(f'COPY "{table}" ({cols}) FROM STDIN') as out:
        for r in rows:
            out.write_row([None if (v is None or v is pd.NA or (isinstance(v, float) and np.isnan(v))) else
                           v.item() if isinstance(v, np.generic) else v for v in r])


def load(raw: pd.DataFrame, calls: pd.DataFrame, seasons, url: str) -> dict:
    import psycopg

    done = finished(raw)
    d = score(calls, seasons)
    d = d[d.game_id.isin(done)].reset_index(drop=True)
    teams, tells = team_games(d), find_tells(d)
    ranked, habits = team_seasons(d), season_habits(d)
    # Every finished game so far counts, so this is ready for each team's next one.
    calc = calculator.season_table(calls[calls.game_id.isin(done)], max(seasons), calculator.read())
    games = d.drop_duplicates("game_id")
    counts = dict(games=len(games), plays=len(d), team_games=len(teams), tells=len(tells),
                  team_seasons=len(ranked), habits=len(habits), calculator_teams=len(calc))
    with psycopg.connect(url) as conn, conn.cursor() as cur:
        cur.execute(SCHEMA.read_text())
        cur.execute('DELETE FROM game WHERE season = ANY(%s)', (list(seasons),))
        _copy(cur, "game", ["id", "season", "week", "phase", "date", "away", "home", "away_score", "home_score"],
              ((g.game_id, g.season, g.week, g.season_type, g.game_date, g.away_team, g.home_team, int(g.away_score),
                int(g.home_score)) for g in games.itertuples()))
        _copy(cur, "play", ["game_id", "play_id", "offense", "drive", "drive_result", "quarter", "clock", "down", "to_go",
                            "yards_to_goal", "is_pass", "pass_chance", "surprise", "description"],
              ((p.game_id, int(p.play_id), p.posteam, int(p.fixed_drive), p.fixed_drive_result, int(p.qtr), p.time,
                int(p.down), int(p.ydstogo), int(p.yardline_100), bool(p.is_pass), p.p, p.surprise, p.desc)
               for p in d.itertuples()))
        _copy(cur, "team_game", ["game_id", "team", "calls", "guessed", "expected_guessed", "surprise", "predictability"],
              ((t.game_id, t.posteam, t.calls, t.guessed, t.expected_guessed, t.surprise, t.predictability)
               for t in teams.itertuples()))
        _copy(cur, "tell", ["game_id", "team", "rank", "situation", "leans_pass", "passes", "calls", "expected",
                            "season_passes", "season_calls", "season_expected", "habit", "chance", "play_ids"],
              ((t.game_id, t.posteam, t.rank, t.situation, bool(t.leans_pass), t.passes, t.calls, t.expected,
                t.prior_passes, t.prior_calls, t.prior_exp / t.prior_calls if t.prior_calls else None, bool(t.habit),
                t.chance, t.plays) for t in tells.itertuples()))
        cur.execute('DELETE FROM team_season WHERE season = ANY(%s)', (list(seasons),))
        _copy(cur, "team_season", ["season", "team", "rank", "games", "calls", "guessed", "expected_guessed", "gap",
                                   "margin", "epa"],
              ((t.season, t.posteam, t.rank, t.games, t.calls, t.guessed, t.expected_guessed, t.gap, t.margin, t.epa)
               for t in ranked.itertuples()))
        _copy(cur, "habit", ["season", "team", "rank", "situation", "leans_pass", "passes", "calls", "expected",
                             "games_leaned", "games"],
              ((h.season, h.posteam, h.rank, h.situation, bool(h.leans_pass), h.passes, h.calls, h.expected,
                h.games_leaned, h.games) for h in habits.itertuples()))
        cur.execute("DELETE FROM calculator_team")
        _copy(cur, "calculator_team", ["team", "season", "games", "leans", "run_defense", "pass_defense"],
              ((t["team"], t["season"], t["games"], json.dumps(t["leans"]), t["run_defense"], t["pass_defense"])
               for t in calc))
    return counts
