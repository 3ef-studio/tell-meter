import numpy as np
import pandas as pd
import pytest

from tell_meter.attempts import SETTINGS, add_history, backtest, official_attempts, predict


def league(seed=1, seasons=(2019, 2020, 2021, 2022), teams=8, weeks=16, habit=0.0):
    """Made-up games. `habit` is how far apart the teams' real pass rates are."""
    rng = np.random.default_rng(seed)
    names, rows = [f"T{i}" for i in range(teams)], []
    lean = dict(zip(names, np.linspace(-habit, habit, teams)))
    for s in seasons:
        for w in range(1, weeks + 1):
            order = rng.permutation(names)
            for a, b in zip(order[::2], order[1::2]):
                line = rng.normal(0, 5)
                for me, you, spread in ((a, b, line), (b, a, -line)):
                    calls = int(rng.integers(50, 75))
                    passes = rng.binomial(calls, 0.58 + lean[me])
                    rows.append(dict(game_id=f"{s}_{w:02}_{a}_{b}", team=me, opponent=you, season=s, week=w,
                                     date=f"{s}-{w:02}", spread=spread, total=45.0, calls=calls, passes=passes,
                                     expected=calls * 0.58, attempts=rng.binomial(passes, 0.88)))
    return pd.DataFrame(rows)


def test_attempts_are_counted_like_the_nfl_does():
    base = dict(game_id="g", posteam="AAA", complete_pass=0.0, incomplete_pass=0.0, interception=0.0,
                two_point_attempt=0.0, play_type="pass")
    plays = [dict(complete_pass=1.0), dict(incomplete_pass=1.0), dict(interception=1.0),
             dict(incomplete_pass=1.0, play_type="qb_spike"),
             dict(),  # a sack or scramble: no throw
             dict(complete_pass=1.0, two_point_attempt=1.0), dict(complete_pass=1.0, play_type="no_play")]
    raw = pd.DataFrame([{**base, **p} for p in plays])
    assert official_attempts(raw).to_dict() == {("g", "AAA"): 4}


@pytest.mark.parametrize("model", SETTINGS)
def test_a_game_never_informs_its_own_prediction_or_an_earlier_one(model):
    t = league(habit=0.1)
    changed = t.copy()
    late = (t.season == 2022) & (t.week >= 10)
    changed.loc[late, ["calls", "passes", "attempts"]] = [90, 90, 90]
    changed.loc[late, "expected"] = 10.0
    week = t[t.season == 2022].week.to_numpy()
    a, b = predict(t, 2022, model), predict(changed, 2022, model)
    np.testing.assert_allclose(a[week <= 10], b[week <= 10])
    assert not np.allclose(a[week > 10], b[week > 10])


def test_history_starts_at_the_league_average_and_moves_toward_the_team():
    t = add_history(league(habit=0.1), half_life=5, prior=1)
    last = t[(t.season == 2022) & (t.week == 16)].set_index("team").own_lean
    assert last["T7"] > 0.05 and last["T0"] < -0.05


def test_finds_a_real_habit_and_claims_nothing_when_there_is_none():
    real = backtest(league(habit=0.15), [2022])["together"]["models"]["tell_meter"]
    none = backtest(league(habit=0.0), [2022])["together"]["models"]["tell_meter"]
    assert real["correlation"] > 0.5
    assert abs(none["correlation"]) < 0.25
