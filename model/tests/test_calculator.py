import lightgbm as lgb
import numpy as np
import pandas as pd
import pytest

from tell_meter import calculator as c


def plays(seasons=(2023, 2024), weeks=6, calls=60, lean=0.0, seed=0):
    """Made-up plays. T0 passes `lean` more often than the league in shotgun."""
    rng = np.random.default_rng(seed)
    out = []
    for s in seasons:
        for w in range(1, weeks + 1):
            for t in range(4):
                n = calls
                g = pd.DataFrame({
                    "season": s, "week": w, "game_id": f"{s}_{w}_{t}", "posteam": f"T{t}", "defteam": f"T{(t + 1) % 4}",
                    "down": rng.integers(1, 5, n).astype(float), "ydstogo": rng.integers(1, 15, n).astype(float),
                    "yardline_100": rng.integers(15, 99, n).astype(float), "goal_to_go": 0.0,
                    "qtr": rng.integers(1, 5, n).astype(float), "half_seconds_remaining": rng.integers(0, 1800, n).astype(float),
                    "game_seconds_remaining": 0.0, "score_differential": rng.integers(-14, 15, n).astype(float),
                    "score_per_minute": 0.0, "shotgun": (rng.random(n) < 0.6).astype(float), "epa": rng.normal(0, 1, n),
                })
                p = np.clip(0.2 + 0.15 * g.down + 0.2 * g.shotgun + (lean if t == 0 else 0) * g.shotgun, 0.02, 0.98)
                g["is_pass"] = (rng.random(n) < p).astype(int)
                out.append(g)
    return pd.concat(out, ignore_index=True)


@pytest.fixture(scope="module")
def data():
    d = c.spots(plays(lean=0.25))
    now = d[d.season == 2024].copy()
    trees = {t: c.fit_trees(d[d.season == 2023], t) for t in c.FEATURES}
    for t in c.FEATURES:
        now[f"raw_{t}"] = c.raw_score(trees[t], now[c.FEATURES[t]].to_numpy(float))
    return d, now


def test_the_saved_trees_answer_like_the_original_model(data):
    d, _ = data
    weight = 0.5 ** ((d.season.max() - d.season) / c.HALF_LIFE)
    m = lgb.train(c.SHAPE, lgb.Dataset(d[c.FEATURES["pass"]], d.target_pass, weight=weight), c.ROUNDS)
    raw = m.predict(d[c.FEATURES["pass"]], raw_score=True)
    assert c.raw_score(c.fit_trees(d, "pass"), d[c.FEATURES["pass"]].to_numpy(float)) == pytest.approx(raw, abs=2e-3)


def test_clock_is_rounded_the_way_a_person_enters_it():
    raw = plays(seasons=(2024,), weeks=1, calls=4)
    raw["qtr"], raw["half_seconds_remaining"], raw["score_differential"] = [1.0, 2, 3, 4] * 4, 634.0, 7.0
    d = c.spots(raw).head(4)
    assert d.half_seconds_remaining.unique().tolist() == [660.0]
    assert d.game_seconds_remaining.tolist() == [2460.0, 2460.0, 660.0, 660.0]
    assert d.score_per_minute.iloc[3] == pytest.approx(7 / 12)


def test_leans_find_the_team_that_leans_and_only_there(data):
    leans = c.team_leans(data[1])
    assert leans["T0"]["pass_look:shotgun"] > 0.08
    assert abs(leans["T0"]["pass_look:under"]) < 0.08
    assert max(abs(leans[t]["pass_look:shotgun"]) for t in ("T1", "T2", "T3")) < leans["T0"]["pass_look:shotgun"]


def test_leans_for_a_game_never_use_that_game_or_later(data):
    _, now = data
    a = c.leans_before(now, "pass")
    assert (a[now.week == 1].fillna(0) == 0).all().all()
    changed = now.copy()
    late = changed.week >= 4
    changed.loc[late, "target_pass"] = 1 - changed.loc[late, "target_pass"]
    b = c.leans_before(changed, "pass")
    early = (now.week <= 4).to_numpy()
    pd.testing.assert_frame_equal(a[early], b[early])
    assert not a[~early].equals(b[~early])


def test_defense_ranks_run_from_best_to_worst():
    d = pd.DataFrame({"defteam": ["A", "B", "A", "B"], "is_pass": [0, 0, 1, 1], "epa": [-0.2, 0.1, 0.3, 0.0]})
    assert c.defense_ranks(d) == {"A": {"run": 1, "pass": 2}, "B": {"run": 2, "pass": 1}}


SPOT = dict(down=1.0, ydstogo=10.0, yardline_100=60.0, qtr=4.0, half_seconds_remaining=300.0, game_seconds_remaining=300.0)


def test_the_shipped_model_knows_about_running_out_the_clock():
    m = c.read()
    ahead, behind = (c.predict(m, {**SPOT, "score_differential": s}, {})["league"]["overall"] for s in (10.0, -10.0))
    assert ahead < 0.2 and behind > 0.7


def test_the_overall_answer_sits_between_the_two_formations():
    m = c.read()
    for score in (-14.0, 0.0, 14.0):
        r = c.predict(m, {**SPOT, "score_differential": score}, {"pass": 0.05, "shotgun": -0.1})["team"]
        assert min(r["shotgun"], r["under"]) <= r["overall"] <= max(r["shotgun"], r["under"])
