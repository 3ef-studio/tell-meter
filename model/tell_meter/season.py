"""Season view: which offenses are easy to read, what their habits are, and whether it costs them."""
from __future__ import annotations

import numpy as np
import pandas as pd

from .tells import candidates, pick, situations

HABIT_CALLS = 30
HABIT_Z = 3.0
HABIT_LEAN = 0.08


def team_seasons(d: pd.DataFrame) -> pd.DataFrame:
    """One row per offense and season, ranked by what it gave away beyond its situations.

    The raw share guessed isn't used for ranking. Teams that trail face obvious passing downs, so it partly measures
    losing. `gap` is the share guessed minus the share a team following the league model would give up.
    """
    x = d.assign(var=d.expected_guessed * (1 - d.expected_guessed))
    t = x.groupby(["season", "posteam"]).agg(
        games=("game_id", "nunique"), calls=("p", "size"), guessed=("guessed", "mean"),
        expected_guessed=("expected_guessed", "mean"), var=("var", "sum"), epa=("epa", "mean")).reset_index()
    t["gap"] = t.guessed - t.expected_guessed
    t["margin"] = 1.96 * np.sqrt(t["var"]) / t.calls
    t["rank"] = t.groupby("season").gap.rank(ascending=False, method="first").astype(int)
    return t.drop(columns="var")


def season_cells(d: pd.DataFrame) -> pd.DataFrame:
    """Each team's pass rate in each situation against the league's, over the whole season.

    The model is slightly off in some situations for everyone. That shared error is measured on the other teams and
    added to the expectation, so it can't pass for a team habit.
    """
    d = d.reset_index(drop=True)
    c = candidates(d, situations(d))
    c["above"] = c.passes - c.exp
    key = ["season", "cut", "situation"]
    t = c.groupby(["posteam", *key]).agg(
        passes=("passes", "sum"), calls=("calls", "sum"), exp=("exp", "sum"), var=("var", "sum"),
        games=("game_id", "nunique"), plays=("plays", "sum"), game_ids=("game_id", list), leans=("above", list),
        sizes=("calls", list), game_plays=("plays", list)).reset_index()
    league = t.groupby(key)[["passes", "exp", "calls"]].transform("sum")
    others = league.calls - t.calls
    shared = ((league.passes - t.passes) - (league.exp - t.exp)) / others.where(others > 0)
    t["shared"] = shared.fillna(0.0)
    t["expected"] = (t.exp / t.calls + t.shared).clip(0.01, 0.99)
    t["lean"] = t.passes / t.calls - t.expected
    t["z"] = t.lean * t.calls / np.sqrt(t["var"])
    t["leans_pass"] = t.lean > 0
    t["games_leaned"] = [sum((x - s * n) * (1 if up else -1) > 0 for x, n in zip(above, size)) for above, size, s, up in
                         zip(t.leans, t.sizes, t.shared, t.leans_pass)]
    return t


def is_habit(t: pd.DataFrame) -> pd.Series:
    return (t.calls >= HABIT_CALLS) & (t.z.abs() >= HABIT_Z) & (t.lean.abs() >= HABIT_LEAN)


def season_habits(d: pd.DataFrame) -> pd.DataFrame:
    t = season_cells(d)
    t = t[is_habit(t)].copy()
    if t.empty:
        return t.assign(rank=[])
    # Play ids repeat between games, so overlap is judged on game and play together.
    t["plays"] = [[(g, p) for g, ps in zip(gs, pl) for p in ps] for gs, pl in zip(t.game_ids, t.game_plays)]
    t["habit"], t["strength"], t["score"] = True, t.z.abs(), t.z.abs()
    t = pd.concat([pick(g) for _, g in t.groupby(["season", "posteam"], sort=False)])
    t["rank"] = t.groupby(["season", "posteam"]).cumcount() + 1
    return t.reset_index(drop=True)


def habits_by_chance(d: pd.DataFrame, sims=20, seed=7) -> float:
    """Habits per season that would be listed if every team simply followed the league model."""
    rng = np.random.default_rng(seed)
    n = [len(season_habits(d.assign(is_pass=(rng.random(len(d)) < d.p).astype(int)))) for _ in range(sims)]
    return float(np.mean(n) / d.season.nunique())


def habits_hold_up(d: pd.DataFrame, split_week=9) -> dict:
    """Habits found before `split_week`: how far does the team lean the same way in the rest of the season?"""
    early, late = season_cells(d[d.week < split_week]), season_cells(d[d.week >= split_week])
    e = early[is_habit(early)]
    key = ["season", "posteam", "cut", "situation"]
    m = e.merge(late, on=key, suffixes=("", "_late"))
    side = np.sign(m.lean)
    return dict(habits=len(m), early_lean=round(float(np.average(m.lean.abs(), weights=m.calls)), 3),
                later_lean=round(float(np.average(side * m.lean_late, weights=m.calls_late)), 3),
                same_direction=round(float((side * m.lean_late > 0).mean()), 3))


def _interval(values):
    return [round(float(v), 4) for v in np.percentile(values, [2.5, 97.5])]


def impact(d: pd.DataFrame, reps=1000, play_reps=200, seed=7) -> dict:
    """Does being easy to read cost points? Checked across team seasons, then play by play."""
    t = team_seasons(d)
    rng = np.random.default_rng(seed)

    def corr(col):
        a, b = t[col].to_numpy(), t.epa.to_numpy()
        draws = [np.corrcoef(a[i], b[i])[0, 1] for i in (rng.integers(0, len(t), len(t)) for _ in range(reps))]
        return dict(r=round(float(np.corrcoef(a, b)[0, 1]), 3), interval=_interval(draws))

    out = dict(through=str(d.game_date.max()), seasons=[int(d.season.min()), int(d.season.max())], team_seasons=len(t),
               gap_vs_epa=corr("gap"), situations_vs_epa=corr("expected_guessed"))

    # Play by play: compare calls of the same type in the same down, distance and field position, and see what
    # 10 more points of "the model saw it coming" goes with. Games are resampled whole.
    x = d[d.down <= 3].copy()
    x["seen"] = np.where(x.is_pass == 1, x.p, 1 - x.p)
    x["cell"] = x.groupby(["is_pass", "down", pd.cut(x.ydstogo, [0, 2, 5, 9, 10, 99]),
                           pd.cut(x.yardline_100, [0, 10, 20, 50, 80, 100])], observed=True).ngroup()
    x["game"] = x.groupby("game_id").ngroup()
    for name, is_pass in (("pass", 1), ("run", 0)):
        y = x[x.is_pass == is_pass]
        mean = y.groupby("cell")[["epa", "seen"]].transform("mean")
        a, b = y.epa - mean.epa, y.seen - mean.seen
        n = x.game.max() + 1
        top, bottom = np.bincount(y.game, a * b, n), np.bincount(y.game, b * b, n)
        draws = []
        for _ in range(play_reps):
            i = rng.integers(0, n, n)
            draws.append(0.1 * top[i].sum() / bottom[i].sum())
        out[f"{name}_epa_per_10_points"] = dict(change=round(float(0.1 * top.sum() / bottom.sum()), 4),
                                                interval=_interval(draws))
    return out
