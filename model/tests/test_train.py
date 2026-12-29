import numpy as np
import pandas as pd
import pytest

from tell_meter import train
from tell_meter.train import entropy, gain_interval, metrics, surprisal


def test_surprisal_is_in_bits():
    assert surprisal([1, 0], [0.5, 0.5]) == pytest.approx([1, 1])
    assert surprisal([1, 0], [0.75, 0.75]) == pytest.approx([0.415, 2.0], abs=1e-3)


def test_surprisal_averages_to_entropy_when_calibrated():
    rng = np.random.default_rng(0)
    p = rng.uniform(0.05, 0.95, 200_000)
    y = rng.random(p.size) < p
    assert (surprisal(y, p) - entropy(p)).mean() == pytest.approx(0, abs=0.01)


def test_no_gain_is_reported_as_no_gain():
    rng = np.random.default_rng(1)
    d = pd.DataFrame({"game_id": np.repeat(np.arange(200), 50)})
    y = rng.integers(0, 2, len(d))
    p = rng.uniform(0.3, 0.7, len(d))
    q = rng.uniform(0.3, 0.7, len(d))
    _, lo, hi = gain_interval(d, y, p, q)
    assert lo < 0 < hi


def test_metrics_on_a_known_case():
    m = metrics([1, 0], [0.8, 0.4])
    assert m["accuracy"] == 1 and m["brier"] == pytest.approx(0.10)


def test_a_season_is_scored_only_by_earlier_seasons(monkeypatch):
    seen = {}

    class Spy:
        def __init__(self, features): ...
        def fit(self, d):
            seen["seasons"] = set(d.season)
            return self
        def predict(self, d):
            return np.full(len(d), 0.5)

    monkeypatch.setattr(train, "Boosted", Spy)
    calls = pd.DataFrame({"season": [2023, 2024, 2025, 2026]})
    train.predict_season(calls, 2025, [])
    assert seen["seasons"] == {2023, 2024}
    with pytest.raises(ValueError):
        train.predict_season(calls, 2023, [])
