"""Find the situations where an offense gave its call away, and say how much to trust each one.

A game is about 60 calls cut into dozens of overlapping situations, so something always looks one-sided. Two checks
keep that honest:

* chance: how often a team that simply followed the league model would show a tell this strong somewhere in the game.
* habit: whether the same lean was already there in the team's earlier games that season. Habits carry over to the
  next game (docs/EXPERIMENT.md); one-game patterns mostly don't.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

MIN_CALLS = 6
ONE_SIDED = 0.75
MIN_EXCESS = 0.10
MAX_CHANCE = 0.50  # a one-game pattern that luck would produce this often isn't shown
HABIT_CALLS = 20
HABIT_Z = 2.0
HABIT_BONUS = 3.0  # cap, so a mild old habit never hides an overwhelming tell from this game
MAX_TELLS = 5
MAX_OVERLAP = 0.6
SIMULATIONS = 200

ORDINAL = {1: "1st", 2: "2nd", 3: "3rd", 4: "4th"}


def situations(d: pd.DataFrame) -> pd.DataFrame:
    """One column per way of cutting the game up. Values are the labels readers see."""
    down = d.down.astype(int).map(ORDINAL) + " down"
    look = pd.Series(np.select([d.no_huddle == 1, d.shotgun == 1], ["no huddle", "shotgun"], "under center"), d.index)
    dist = pd.cut(d.ydstogo, [0, 3, 6, 9, 10, 99], labels=["1–3", "4–6", "7–9", "10", "11+"]).astype(str) + " to go"
    zone = pd.Series(np.select([d.yardline_100 <= 20, d.yardline_100 >= 80],
                               ["in the red zone", "inside their own 20"], "between the 20s"), d.index)
    score = pd.Series(np.select([d.score_differential >= 9, d.score_differential <= -9],
                                ["leading by 9+", "trailing by 9+"], "within one score"), d.index)
    after = d.prev_pass.map({1.0: "after a pass", 0.0: "after a run"}).fillna("to open the drive")
    cap = lambda s: s.str[0].str.upper() + s.str[1:]
    return pd.DataFrame({
        "look": cap(look),
        "down_distance": down + ", " + dist,
        "down_look": down + ", " + look,
        "zone_down": down + " " + zone,
        "score_down": down + ", " + score,
        "after_down": down + ", " + after,
    }, index=d.index)


def strength(k, n, expected):
    """Evidence that the pass rate k/n differs from the expected one (log-likelihood ratio, in nats)."""
    k, n, e = np.asarray(k, float), np.asarray(n, float), np.clip(np.asarray(expected, float), 1e-6, 1 - 1e-6)
    q = np.clip(k / n, 1e-9, 1 - 1e-9)
    return n * (q * np.log(q / e) + (1 - q) * np.log((1 - q) / (1 - e)))


def qualifies(k, n, expected):
    r = k / n
    return (n >= MIN_CALLS) & (
        ((r >= ONE_SIDED) & (r - expected >= MIN_EXCESS)) | ((r <= 1 - ONE_SIDED) & (expected - r >= MIN_EXCESS))
    )


def strongest_by_chance(d: pd.DataFrame, cuts: pd.DataFrame, sims=SIMULATIONS, seed=7) -> pd.DataFrame:
    """For each team-game, the strongest tell found when calls are drawn from the league model instead."""
    team_game = d.groupby(["game_id", "posteam"]).ngroup().to_numpy()
    size = team_game.max() + 1
    p = d.p.to_numpy()
    prepared = []
    for c in cuts:
        cell = pd.Series(list(zip(team_game, cuts[c]))).factorize()[0]
        n = np.bincount(cell)
        owner = np.zeros(len(n), int)
        owner[cell] = team_game
        prepared.append((cell, n, np.bincount(cell, p) / n, owner))
    rng = np.random.default_rng(seed)
    best = np.zeros((size, sims))
    for s in range(sims):
        y = (rng.random(len(p)) < p).astype(float)
        for cell, n, e, owner in prepared:
            k = np.bincount(cell, y)
            ok = qualifies(k, n, e)
            np.maximum.at(best[:, s], owner[ok], strength(k[ok], n[ok], e[ok]))
    keys = d[["game_id", "posteam"]].drop_duplicates()
    order = d.groupby(["game_id", "posteam"]).ngroup().loc[keys.index].to_numpy()
    return pd.DataFrame(best[order], index=pd.MultiIndex.from_frame(keys))


def candidates(d: pd.DataFrame, cuts: pd.DataFrame) -> pd.DataFrame:
    """Every team/game/situation, with the same team's record in it from earlier weeks of the season."""
    out = []
    for c in cuts:
        t = (d.assign(cut=c, situation=cuts[c], var=d.p * (1 - d.p))
             .groupby(["season", "posteam", "cut", "situation", "week", "game_id"], observed=True)
             .agg(passes=("is_pass", "sum"), calls=("is_pass", "size"), exp=("p", "sum"), var=("var", "sum"),
                  plays=("play_id", lambda s: [int(v) for v in s])).reset_index())
        g = t.groupby(["season", "posteam", "cut", "situation"], sort=False)
        for col in ("passes", "calls", "exp", "var"):
            t[f"prior_{col}"] = g[col].cumsum() - t[col]
        out.append(t)
    t = pd.concat(out, ignore_index=True)
    t["expected"] = t.exp / t.calls
    t["strength"] = strength(t.passes, t.calls, t.expected)
    t["leans_pass"] = t.passes / t.calls > t.expected
    z = (t.prior_passes - t.prior_exp) / np.sqrt(t.prior_var.where(t.prior_var > 0))
    t["prior_z"] = z.fillna(0.0)
    signed = np.where(t.leans_pass, t.prior_z, -t.prior_z)
    t["habit"] = (t.prior_calls >= HABIT_CALLS) & (signed >= HABIT_Z)
    t["score"] = t.strength + np.where(t.habit, np.minimum(t.prior_z**2 / 2, HABIT_BONUS), 0.0)
    return t


def pick(group: pd.DataFrame) -> pd.DataFrame:
    """Up to MAX_TELLS by combined evidence, skipping ones that mostly repeat plays already covered."""
    chosen, covered = [], []
    for i, row in group.sort_values("score", ascending=False, kind="stable").iterrows():
        plays = set(row.plays)
        if any(len(plays & c) > MAX_OVERLAP * min(len(plays), len(c)) for c in covered):
            continue
        chosen.append(i)
        covered.append(plays)
        if len(chosen) == MAX_TELLS:
            break
    return group.loc[chosen]


def find_tells(d: pd.DataFrame, sims=SIMULATIONS) -> pd.DataFrame:
    d = d.reset_index(drop=True)
    cuts = situations(d)
    t = candidates(d, cuts)
    t = t[qualifies(t.passes, t.calls, t.expected)].reset_index(drop=True)
    luck = strongest_by_chance(d, cuts, sims)
    if t.empty:
        return t.assign(chance=[], rank=[])
    rows = luck.loc[pd.MultiIndex.from_frame(t[["game_id", "posteam"]])].to_numpy()
    t["chance"] = (1 + (rows >= t.strength.to_numpy()[:, None]).sum(1)) / (1 + sims)
    t = t[t.habit | (t.chance <= MAX_CHANCE)]
    parts = [pick(g) for _, g in t.groupby(["game_id", "posteam"], sort=False)]
    if not parts:
        return t.assign(rank=[])
    t = pd.concat(parts)
    t["rank"] = t.groupby(["game_id", "posteam"]).cumcount() + 1
    return t.reset_index(drop=True)


def habit_check(d: pd.DataFrame) -> dict:
    """Do habits known before a game show up in it? Uses every situation, not just the tells that were picked."""
    d = d.reset_index(drop=True)
    t = candidates(d, situations(d))
    t = t[t.prior_calls >= HABIT_CALLS]
    side = np.sign(t.prior_passes - t.prior_exp)
    t = t.assign(follow=side * (t.passes - t.exp), known=t.prior_z.abs() >= HABIT_Z)
    g = t.groupby("known").agg(follow=("follow", "sum"), calls=("calls", "sum"), situations=("calls", "size"))
    return {("habit" if k else "no habit"): dict(lean_points=round(100 * r.follow / r.calls, 1),
            situations=int(r.situations)) for k, r in g.iterrows()}
