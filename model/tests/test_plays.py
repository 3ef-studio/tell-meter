from datetime import date

import numpy as np
import pandas as pd

from tell_meter.plays import FEATURES, build_calls, current_season


def test_only_real_run_pass_choices_are_kept(raw):
    d = build_calls(raw(
        {"pass": 1.0, "desc": "keep: pass"}, {"desc": "keep: run"}, {"qb_kneel": 1.0}, {"qb_spike": 1.0, "pass": 1.0},
        {"two_point_attempt": 1.0}, {"special": 1.0}, {"aborted_play": 1.0}, {"down": np.nan},
        {"rush": 0.0, "desc": "kickoff"},
    ))
    assert d.desc.tolist() == ["keep: pass", "keep: run"]
    assert d.is_pass.tolist() == [1, 0]


def test_spread_is_from_the_offense_point_of_view(raw):
    d = build_calls(raw({"posteam": "BBB", "defteam": "AAA"}, {"posteam": "AAA"}))
    assert d.off_spread.tolist() == [3.0, -3.0]


def test_features_never_look_at_this_play_or_later_ones(raw):
    """Flip the outcome of play 3 onward: features up to and including play 3 must not move."""
    a = raw({"pass": 1.0}, {}, {"pass": 1.0}, {}, {"pass": 1.0})
    b = a.copy()
    late = b.play_id >= 3
    b.loc[late, ["pass", "rush"]] = 1 - b.loc[late, ["pass", "rush"]].to_numpy()
    b.loc[late, ["yards_gained", "epa"]] = 99.0
    fa, fb = build_calls(a)[FEATURES], build_calls(b)[FEATURES]
    pd.testing.assert_frame_equal(fa.iloc[:3], fb.iloc[:3])
    assert not fa.iloc[3:].equals(fb.iloc[3:])  # the later ones do use what came before


def test_previous_calls_reset_with_each_drive(raw):
    d = build_calls(raw({"pass": 1.0}, {}, {"fixed_drive": 2}, {"fixed_drive": 2}))
    assert d.drive_play.tolist() == [1, 2, 1, 2]
    assert d.prev_pass.fillna(-1).tolist() == [-1, 1, -1, 0]


def test_january_belongs_to_the_season_that_started_last_year():
    assert [current_season(date(*d)) for d in [(2027, 1, 3), (2027, 9, 1), (2027, 9, 14)]] == [2026, 2026, 2027]
