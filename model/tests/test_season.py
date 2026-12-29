import numpy as np
import pandas as pd
import pytest

from tell_meter.season import habits_by_chance, impact, season_cells, season_habits, team_seasons
from test_tells import season


def league(teams=8, weeks=12, **lean):
    """Eight made-up teams that follow the model, plus any lean given for team T0."""
    parts = []
    for i in range(teams):
        g = season(weeks=weeks, seed=i, **(lean if i == 0 else {}))
        parts.append(g.assign(posteam=f"T{i}", game_id=g.game_id + f"-{i}"))
    d = pd.concat(parts, ignore_index=True)
    d["guessed"] = ((d.p >= 0.5) == (d.is_pass == 1)).astype(float)
    d["expected_guessed"] = np.maximum(d.p, 1 - d.p)
    d["epa"] = 0.0
    d["game_date"] = "2025-12-01"
    return d


def test_ranking_ignores_easy_situations():
    """A team stuck in obvious downs is guessed often, but only a team that adds to that ranks as easy to read."""
    base = dict(season=2025, game_id="g", epa=0.0, p=0.5)
    obvious = pd.DataFrame({**base, "posteam": "OBVIOUS", "guessed": [1.0] * 9 + [0.0], "expected_guessed": 0.9})
    leaky = pd.DataFrame({**base, "posteam": "LEAKY", "guessed": [1.0] * 7 + [0.0] * 3, "expected_guessed": 0.55})
    t = team_seasons(pd.concat([obvious, leaky])).set_index("posteam")
    assert t.guessed["OBVIOUS"] > t.guessed["LEAKY"]
    assert t["rank"]["LEAKY"] == 1 and t.gap["OBVIOUS"] == pytest.approx(0)


def test_the_margin_covers_teams_with_nothing_to_find():
    inside = []
    for s in range(6):
        d = league()
        rng = np.random.default_rng(100 + s)
        d["guessed"] = (rng.random(len(d)) < d.expected_guessed).astype(float)
        t = team_seasons(d)
        inside += (t.gap.abs() <= t.margin).tolist()
    assert np.mean(inside) > 0.85


def test_a_planted_habit_is_found_for_the_right_team():
    h = season_habits(league(under_center_pass=0.1))
    top = h[(h.posteam == "T0") & (h["rank"] == 1)].iloc[0]
    assert "nder center" in top.situation and not top.leans_pass
    assert top.games_leaned >= top.games - 2


def test_an_error_shared_by_the_league_is_not_a_habit():
    """If every team runs more under center than the model thinks, that is the model's mistake."""
    d = pd.concat([season(weeks=12, seed=i, under_center_pass=0.25).assign(
        posteam=f"T{i}", game_id=lambda x, i=i: x.game_id + f"-{i}") for i in range(8)], ignore_index=True)
    look = season_cells(d).query("situation == 'Under center'")
    assert look.shared.max() < -0.15 and look.lean.abs().max() < 0.12


def test_almost_no_habits_by_luck():
    assert habits_by_chance(league(), sims=10) < 1.5


def test_impact_finds_a_planted_cost():
    d = pd.concat([league(), league().assign(season=2024, game_id=lambda x: x.game_id + "b")], ignore_index=True)
    seen = np.where(d.is_pass == 1, d.p, 1 - d.p)
    d["epa"] = np.random.default_rng(0).normal(0, 0.2, len(d)) - 0.5 * seen
    r = impact(d, reps=50, play_reps=50)
    assert r["run_epa_per_10_points"]["change"] == pytest.approx(-0.05, abs=0.02)
    assert r["pass_epa_per_10_points"]["interval"][1] < 0
