"""Pass attempts: predict a team's official attempts before kickoff, then check against what happened.

Attempts are built from three smaller predictions: how many run/pass calls a team makes, what share are passes, and
how many of those passes end as an official attempt (sacks, scrambles and plays wiped out by a penalty don't).
Everything uses earlier games, the opponent, the spread and the total. Nothing from the game itself is used.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

from .load import finished
from .plays import FIRST_SEASON, RAW_COLUMNS, SITUATION, build_calls
from .train import predict_season

THROWS = ["complete_pass", "incomplete_pass", "interception"]
COLUMNS = [*RAW_COLUMNS, "play_type", *THROWS]
FIRST_HISTORY = 2019  # the play model needs three earlier seasons to train on

# Chosen on 2022-2024 only, separately for each model so the simple one gets a fair chance.
# half_life: games until an old game counts half. prior: games' worth of "league average" mixed in.
SETTINGS = {
    "recent_average": dict(half_life=5, prior=4),
    "recent_average_and_lines": dict(half_life=5, prior=1),
    "parts_plain_rate": dict(half_life=3, prior=1),
    "tell_meter": dict(half_life=3, prior=1),
}
LINES = ["spread", "total"]


def official_attempts(raw: pd.DataFrame) -> pd.Series:
    """Attempts as the NFL counts them: a throw that stood. Spikes count; sacks, scrambles and two-point tries don't."""
    threw = raw[THROWS].fillna(0).sum(axis=1) > 0
    real = threw & (raw.two_point_attempt != 1) & (raw.play_type != "no_play")
    return real[real].index.to_series().groupby([raw.game_id, raw.posteam]).size()


def expected_passes(calls: pd.DataFrame, seasons) -> pd.DataFrame:
    """Each call with the league's chance of a pass from the situation alone.

    Formation is left out on purpose: lining up in shotgun more often is part of a team's tendency to pass.
    """
    return pd.concat([calls[calls.season == s].assign(p=predict_season(calls, s, SITUATION)) for s in seasons],
                     ignore_index=True)


def team_games(raw: pd.DataFrame, scored: pd.DataFrame) -> pd.DataFrame:
    """One row per team and game: what was known before it, and what happened."""
    key = ["game_id", "posteam"]
    t = scored.groupby(key).agg(
        season=("season", "first"), week=("week", "first"), date=("game_date", "first"), opponent=("defteam", "first"),
        spread=("off_spread", "first"), total=("total_line", "first"), calls=("is_pass", "size"),
        passes=("is_pass", "sum"), expected=("p", "sum")).reset_index().rename(columns={"posteam": "team"})
    actual = official_attempts(raw).rename("attempts").rename_axis(["game_id", "team"]).reset_index()
    t = t.merge(actual, on=["game_id", "team"], how="left")
    t["attempts"] = t.attempts.fillna(0)
    return t.sort_values(["date", "game_id", "team"], kind="stable").reset_index(drop=True)


def _before(t: pd.DataFrame, who: str, top: str, bottom: str | None, half_life: float, prior: float) -> np.ndarray:
    """A running average of top/bottom over `who`'s earlier games, pulled toward the league's own average so far.

    With no `bottom` it is the average per game. History carries over from last season, fading at the same rate.
    """
    size = t[bottom].to_numpy(float) if bottom else np.ones(len(t))
    value, out, decay = t[top].to_numpy(float), np.zeros(len(t)), 0.5 ** (1 / half_life)
    seen: dict[str, tuple[float, float]] = {}
    all_top = all_bottom = games = 0.0
    dates, teams = t.date.to_numpy(), t[who].to_numpy()
    start = 0
    while start < len(t):
        end = start
        while end < len(t) and dates[end] == dates[start]:  # games on one day can't inform each other
            end += 1
        league = all_top / all_bottom if all_bottom else np.nan
        per_game = all_bottom / games if games else 1.0
        for i in range(start, end):
            a, b = seen.get(teams[i], (0.0, 0.0))
            out[i] = (a + prior * per_game * league) / (b + prior * per_game)
        for i in range(start, end):
            a, b = seen.get(teams[i], (0.0, 0.0))
            seen[teams[i]] = (a * decay + value[i], b * decay + size[i])
            all_top, all_bottom, games = all_top + value[i], all_bottom + size[i], games + 1
        start = end
    return out


def add_history(t: pd.DataFrame, half_life: float, prior: float) -> pd.DataFrame:
    t = t.assign(above=t.passes - t.expected)
    for name, top, bottom in (("attempts", "attempts", None), ("calls", "calls", None), ("rate", "passes", "calls"),
                              ("lean", "above", "calls"), ("kept", "attempts", "passes")):
        t[f"own_{name}"] = _before(t, "team", top, bottom, half_life, prior)
        t[f"opp_{name}"] = _before(t, "opponent", top, bottom, half_life, prior)
    return t


def _fit_predict(past, now, x, y, weight=None):
    m = LinearRegression().fit(past[x], y, sample_weight=weight)
    return m.predict(now[x])


def predict(t: pd.DataFrame, season: int, model: str, settings: dict | None = None,
            known: str | None = None) -> np.ndarray:
    """Predict one season with formulas fitted only on earlier ones.

    `known` cheats on purpose: it swaps in one part's real value, to measure how much that part matters.
    """
    h = add_history(t, **(settings or SETTINGS[model]))
    past, now = h[(h.season < season) & (h.season > h.season.min())], h[h.season == season]
    if model == "recent_average":
        return now.own_attempts.to_numpy()
    if model == "recent_average_and_lines":
        return _fit_predict(past, now, ["own_attempts", "opp_attempts", *LINES], past.attempts)
    habit = {"parts_plain_rate": "rate", "tell_meter": "lean"}[model]
    calls = _fit_predict(past, now, ["own_calls", "opp_calls", *LINES], past.calls)
    rate = _fit_predict(past, now, [f"own_{habit}", f"opp_{habit}", *LINES], past.passes / past.calls, past.calls)
    kept = _fit_predict(past, now, ["own_kept", "opp_kept", *LINES], past.attempts / past.passes, past.passes)
    parts = dict(calls=calls, rate=rate, kept=kept)
    return calls * rate * kept if known is None else _fill_in(now, parts, known)


def _fill_in(now, parts, known):
    """What the prediction would have been with one part known exactly. Shows where the misses come from."""
    actual = dict(calls=now.calls, rate=now.passes / now.calls, kept=now.attempts / now.passes)
    return np.prod([(actual if k == known else parts)[k] for k in parts], axis=0)


def _gain(t: pd.DataFrame, new: np.ndarray, old: np.ndarray, reps=2000, seed=7) -> dict:
    """How much smaller the average miss is, with a 95% range. Whole games are resampled: both teams share one."""
    better = pd.Series(np.abs(old - t.attempts.to_numpy()) - np.abs(new - t.attempts.to_numpy()))
    g = better.groupby(t.game_id.to_numpy()).agg(["sum", "size"]).to_numpy()
    pick = np.random.default_rng(seed).integers(0, len(g), (reps, len(g)))
    draws = g[pick].sum(1)
    low, high = np.percentile(draws[:, 0] / draws[:, 1], [2.5, 97.5])
    return dict(attempts=round(float(better.mean()), 3), interval=[round(float(low), 3), round(float(high), 3)])


def backtest(t: pd.DataFrame, seasons) -> dict:
    """Predicted against actual for whole unseen seasons, one entry per season and one for all of them."""
    made = {m: {s: predict(t, s, m) for s in range(2021, max(seasons) + 1)} for m in SETTINGS}
    now = {s: t[t.season == s].reset_index(drop=True) for s in range(2021, max(seasons) + 1)}

    def report(group):
        d = pd.concat([now[s] for s in group], ignore_index=True)
        p = {m: np.concatenate([made[m][s] for s in group]) for m in SETTINGS}
        y = d.attempts.to_numpy()
        models = {m: dict(average_miss=round(float(np.abs(v - y).mean()), 3),
                          rmse=round(float(np.sqrt(((v - y) ** 2).mean())), 3), bias=round(float((v - y).mean()), 2),
                          correlation=round(float(np.corrcoef(v, y)[0, 1]), 3)) for m, v in p.items()}
        gains = {m: _gain(d, p["tell_meter"], v) for m, v in p.items() if m != "tell_meter"}
        return dict(team_games=len(d), through=str(d.date.max()), models=models, tell_meter_gain_over=gains)

    # The range around a prediction comes from misses in earlier seasons, then is checked on the unseen ones.
    inside = []
    for s in seasons:
        miss = np.concatenate([now[e].attempts.to_numpy() - made["tell_meter"][e] for e in range(2021, s)])
        low, high = np.percentile(miss, [10, 90])
        error = now[s].attempts.to_numpy() - made["tell_meter"][s]
        inside.append(dict(season=s, low=round(float(low), 1), high=round(float(high), 1),
                           inside=round(float(((error >= low) & (error <= high)).mean()), 3)))
    y = np.concatenate([now[s].attempts for s in seasons])
    knew = {k: round(float(np.abs(np.concatenate([predict(t, s, "tell_meter", known=k) for s in seasons]) - y).mean()), 3)
            for k in ("calls", "rate", "kept")}
    return dict(seasons={str(s): report([s]) for s in seasons}, together=report(list(seasons)), range_80=inside,
                average_miss_if_known=knew)


def run(folder, seasons, download) -> dict:
    """Load the data, drop unfinished games and run the backtest."""
    last = max(seasons)
    raw = pd.concat([pd.read_parquet(download(s, folder), columns=COLUMNS) for s in range(FIRST_SEASON, last + 1)],
                    ignore_index=True)
    raw = raw[raw.game_id.isin(finished(raw))].reset_index(drop=True)
    return backtest(team_games(raw, expected_passes(build_calls(raw), range(FIRST_HISTORY, last + 1))), seasons)
