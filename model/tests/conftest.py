import pandas as pd
import pytest

from tell_meter.plays import RAW_COLUMNS

DEFAULTS = dict(
    game_id="2025_01_AAA_BBB", season=2025, week=1, season_type="REG", game_date="2025-09-07", home_team="BBB",
    away_team="AAA", home_score=20, away_score=17, posteam="AAA", defteam="BBB", qtr=1, time="15:00", down=1.0,
    ydstogo=10.0, yardline_100=75.0, goal_to_go=0, half_seconds_remaining=1800.0, game_seconds_remaining=3600.0,
    score_differential=0.0, posteam_timeouts_remaining=3.0, defteam_timeouts_remaining=3.0, shotgun=0.0,
    no_huddle=0.0, qb_kneel=0.0, qb_spike=0.0, rush=0.0, two_point_attempt=0.0, aborted_play=0.0, special=0.0,
    spread_line=3.0, total_line=44.0, roof="outdoors", fixed_drive=1, fixed_drive_result="Punt", epa=0.1, yards_gained=4.0, desc="play",
)


@pytest.fixture
def raw():
    def make(*plays):
        rows = []
        for i, p in enumerate(plays, 1):
            row = {**DEFAULTS, "play_id": i, "pass": 0.0, **p}
            row["rush"] = p.get("rush", 0.0 if row["pass"] else 1.0)
            rows.append(row)
        return pd.DataFrame(rows)[RAW_COLUMNS]

    return make
