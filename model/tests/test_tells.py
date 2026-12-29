import numpy as np
import pandas as pd
import pytest

from tell_meter.tells import MAX_OVERLAP, find_tells, habit_check, strength


def season(weeks=8, calls=60, seed=0, under_center_pass=None, from_week=1):
    """A made-up team. By default its calls follow p exactly; optionally it leans when under center."""
    rng = np.random.default_rng(seed)
    out = []
    for w in range(1, weeks + 1):
        g = pd.DataFrame({
            "game_id": f"g{w}", "season": 2025, "week": w, "posteam": "AAA", "play_id": range(1, calls + 1),
            "down": rng.integers(1, 4, calls).astype(float), "ydstogo": rng.integers(1, 15, calls).astype(float),
            "yardline_100": rng.integers(1, 99, calls).astype(float), "score_differential": 0.0,
            "shotgun": (rng.random(calls) < 0.6).astype(float), "no_huddle": 0.0,
            "prev_pass": rng.integers(0, 2, calls).astype(float), "p": rng.uniform(0.3, 0.7, calls),
        })
        true = g.p.to_numpy().copy()
        if under_center_pass is not None and w >= from_week:
            true = np.where(g.shotgun == 0, under_center_pass, true)
        g["is_pass"] = (rng.random(calls) < true).astype(int)
        out.append(g)
    return pd.concat(out, ignore_index=True)


def test_strength_is_zero_when_nothing_is_unusual():
    assert strength(5, 10, 0.5) == pytest.approx(0)
    assert strength(10, 10, 0.5) == pytest.approx(10 * np.log(2), rel=1e-3)


def test_a_planted_habit_is_found_and_labeled():
    t = find_tells(season(under_center_pass=0.02), sims=100)
    last = t[(t.week == 8) & (t["rank"] == 1)].iloc[0]
    assert "nder center" in last.situation and not last.leans_pass and last.habit


def test_history_is_only_earlier_games():
    t = find_tells(season(under_center_pass=0.02), sims=100)
    assert (t[t.week == 1].prior_calls == 0).all() and not t[t.week == 1].habit.any()
    # A lean that starts in week 8 has no history, so week 8 can't call it a habit.
    late = find_tells(season(under_center_pass=0.02, from_week=8), sims=100)
    look = late[(late.week == 8) & (late.situation == "Under center")]
    assert len(look) == 1 and not look.habit.iloc[0] and look.chance.iloc[0] < 0.1


def test_chance_is_honest_when_there_is_nothing_to_find():
    d = pd.concat([season(seed=s).assign(posteam=f"T{s}", game_id=lambda x, s=s: x.game_id + f"-{s}") for s in range(40)])
    t = find_tells(d, sims=100)
    games = d.groupby(["game_id", "posteam"]).ngroups
    strong = t[t.chance <= 0.10].groupby(["game_id", "posteam"]).ngroups
    assert strong / games == pytest.approx(0.10, abs=0.05)


def test_picked_tells_do_not_repeat_the_same_plays():
    t = find_tells(season(under_center_pass=0.0), sims=50)
    for _, g in t.groupby("game_id"):
        sets = [set(p) for p in g.plays]
        for i, a in enumerate(sets):
            for b in sets[:i]:
                assert len(a & b) <= MAX_OVERLAP * min(len(a), len(b))


def test_habit_check_separates_real_habits():
    r = habit_check(season(weeks=17, under_center_pass=0.05))
    assert r["habit"]["lean_points"] > 15
