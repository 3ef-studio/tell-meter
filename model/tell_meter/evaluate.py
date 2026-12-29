"""The milestone 1 report: does the model beat down and distance on seasons it has never seen?"""
from __future__ import annotations

import json
import warnings
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

from .plays import FEATURES, FORMATION, SITUATION
from .train import Boosted, DownDistance, Logistic, calibration, gain_interval, metrics


def evaluate(calls, season: int) -> dict:
    past, now = calls[calls.season < season], calls[calls.season == season]
    y = now.is_pass.to_numpy()
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", UserWarning)
        preds = {
            "down and distance (baseline)": DownDistance().fit(past).predict(now),
            "logistic regression": Logistic(FEATURES).fit(past).predict(now),
            "boosted: situation only": Boosted(SITUATION).fit(past).predict(now),
            "boosted: + formation": Boosted(SITUATION + FORMATION).fit(past).predict(now),
            "boosted: + previous calls (final)": Boosted(FEATURES).fit(past).predict(now),
        }
    base = preds["down and distance (baseline)"]
    final = preds["boosted: + previous calls (final)"]
    rows = {}
    for name, p in preds.items():
        rows[name] = metrics(y, p)
        if p is not base:
            rows[name]["gain_vs_baseline"] = gain_interval(now, y, p, base)
    return dict(
        season=season, trained_on=[int(past.season.min()), int(past.season.max())], plays=len(now),
        games=int(now.game_id.nunique()), through=str(now.game_date.max()), models=rows,
        calibration=calibration(y, final).round(4).to_dict("records"),
    )


def write_report(results: list[dict], folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "metrics.json").write_text(json.dumps(results, indent=2) + "\n")
    fig, axes = plt.subplots(1, len(results), figsize=(5.2 * len(results), 5), squeeze=False)
    for ax, r in zip(axes[0], results):
        c = r["calibration"]
        ax.plot([0, 1], [0, 1], color="#999", lw=1, ls="--")
        ax.plot([b["mean_p"] for b in c], [b["pass_rate"] for b in c], marker="o", color="#1f6feb")
        ax.set(title=f"{r['season']} (never seen in training)", xlabel="Predicted chance of a pass",
               ylabel="Actual pass rate", xlim=(0, 1), ylim=(0, 1))
    fig.tight_layout()
    fig.savefig(folder / "calibration.png", dpi=130)
    plt.close(fig)
