import pandas as pd
import pytest

from tell_meter.load import check_target, finished, team_games


def test_loading_somewhere_remote_needs_a_flag():
    remote = "postgresql://u:secret@ep-x.neon.tech/db"
    with pytest.raises(SystemExit) as e:
        check_target(remote, False)
    assert "secret" not in str(e.value)
    assert check_target(remote, True) == "ep-x.neon.tech"
    assert check_target("postgresql://postgres@localhost:5433/tell_meter", False) == "localhost"


@pytest.mark.parametrize("wrap", ["psql '{}'", '"{}"', "DATABASE_URL={}"])
def test_a_bad_paste_is_explained_without_leaking_it(wrap):
    with pytest.raises(SystemExit) as e:
        check_target(wrap.format("postgresql://u:secret@ep-x.neon.tech/db"), True)
    assert "must start with" in str(e.value) and "secret" not in str(e.value)


def test_unfinished_games_are_left_out():
    raw = pd.DataFrame({"game_id": ["a", "a", "b"], "desc": ["run", "END GAME", "run"]})
    assert finished(raw) == {"a"}


def test_the_least_surprising_offense_scores_highest():
    d = pd.DataFrame({"season": 2025, "game_id": ["a", "b", "c"], "posteam": "X", "p": 0.5, "guessed": 1.0,
                      "expected_guessed": 0.5, "surprise": [0.4, 0.7, 1.1]})
    s = team_games(d).set_index("game_id").predictability
    assert s["a"] == 100 and s["a"] > s["b"] > s["c"]
