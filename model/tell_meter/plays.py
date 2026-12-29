"""Download nflverse play-by-play and turn it into one row per real run/pass call."""
from __future__ import annotations

import urllib.request
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

URL = "https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_{season}.parquet"
FIRST_SEASON = 2016

RAW_COLUMNS = """
game_id season week season_type game_date home_team away_team home_score away_score posteam defteam play_id qtr
time down ydstogo yardline_100 goal_to_go half_seconds_remaining game_seconds_remaining score_differential
posteam_timeouts_remaining defteam_timeouts_remaining shotgun no_huddle qb_kneel qb_spike pass rush two_point_attempt
aborted_play special spread_line total_line roof fixed_drive fixed_drive_result epa yards_gained desc
""".split()

# Feature groups, so each can be switched off to see what it is worth.
SITUATION = [
    "down", "ydstogo", "yardline_100", "goal_to_go", "qtr", "half_seconds_remaining", "game_seconds_remaining",
    "score_differential", "off_timeouts", "def_timeouts", "is_home", "off_spread", "total_line", "indoors",
    "postseason", "score_per_minute",
]
FORMATION = ["shotgun", "no_huddle"]
SEQUENCE = ["drive_play", "prev_pass", "prev_yards", "prev2_pass"]
FEATURES = SITUATION + FORMATION + SEQUENCE


def current_season(today: date | None = None) -> int:
    """The latest season with games. Seasons start in the second week of September."""
    today = today or date.today()
    return today.year if (today.month, today.day) >= (9, 12) else today.year - 1


def download(season: int, folder: Path, refresh: bool = False) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"pbp_{season}.parquet"
    if refresh or not path.exists():
        tmp = path.with_suffix(".part")
        urllib.request.urlretrieve(URL.format(season=season), tmp)
        tmp.replace(path)
    return path


def load_raw(seasons, folder: Path) -> pd.DataFrame:
    return pd.concat(
        [pd.read_parquet(download(s, folder), columns=RAW_COLUMNS) for s in seasons], ignore_index=True
    )


def build_calls(raw: pd.DataFrame) -> pd.DataFrame:
    """Keep plays where the offense chose run or pass, and add pre-snap features.

    The label is the call, not the outcome: sacks and scrambles count as passes. Plays wiped out by a penalty
    stay in, because the call was still made. Kneels, spikes, two-point tries, special teams and botched snaps
    go, because they aren't a run/pass choice or the call can't be known.
    """
    r = raw
    keep = (
        ((r["pass"] == 1) | (r["rush"] == 1))
        & r["down"].notna()
        & (r["qb_kneel"] != 1)
        & (r["qb_spike"] != 1)
        & (r["two_point_attempt"] != 1)
        & (r["special"] != 1)
        & (r["aborted_play"] != 1)
    )
    d = r[keep].sort_values(["game_id", "play_id"], kind="stable").reset_index(drop=True)
    d["is_pass"] = (d["pass"] == 1).astype(int)
    d["is_home"] = (d["posteam"] == d["home_team"]).astype(int)
    # spread_line is positive when the home team is favored; flip it to "how favored is the offense".
    d["off_spread"] = np.where(d["is_home"] == 1, d["spread_line"], -d["spread_line"])
    d["off_timeouts"] = d["posteam_timeouts_remaining"]
    d["def_timeouts"] = d["defteam_timeouts_remaining"]
    d["indoors"] = d["roof"].isin(["dome", "closed"]).astype(int)
    d["postseason"] = (d["season_type"] == "POST").astype(int)
    d["score_per_minute"] = d["score_differential"] / (d["game_seconds_remaining"] / 60 + 1)

    drive = d.groupby(["game_id", "fixed_drive", "posteam"], sort=False)
    d["drive_play"] = drive.cumcount() + 1
    # Only ever look backwards: what the defense has already seen on this drive.
    d["prev_pass"] = drive["is_pass"].shift(1)
    d["prev2_pass"] = drive["is_pass"].shift(2)
    d["prev_yards"] = drive["yards_gained"].shift(1)
    for c in FEATURES:
        d[c] = d[c].astype(float)
    return d
