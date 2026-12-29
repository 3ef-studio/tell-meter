"""Models that estimate p(pass) before the snap, and how they are judged."""
from __future__ import annotations

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import KBinsDiscretizer, OneHotEncoder, StandardScaler
from sklearn.compose import ColumnTransformer

EPS = 1e-6
PARAMS = dict(
    objective="binary", learning_rate=0.03, num_leaves=31, min_data_in_leaf=200, feature_fraction=0.8,
    bagging_fraction=0.8, bagging_freq=1, lambda_l2=5.0, verbosity=-1, seed=7, deterministic=True, force_row_wise=True,
)


def clip(p):
    return np.clip(np.asarray(p, float), EPS, 1 - EPS)


def surprisal(y, p):
    """Bits of surprise in the call that was made. 1.0 bit is a coin flip."""
    y, p = np.asarray(y), clip(p)
    return -np.log2(np.where(y == 1, p, 1 - p))


def entropy(p):
    """Average surprise to expect if calls really follow p."""
    p = clip(p)
    return -(p * np.log2(p) + (1 - p) * np.log2(1 - p))


def metrics(y, p) -> dict:
    y, p = np.asarray(y), clip(p)
    return dict(
        log_loss=float(-np.mean(np.where(y == 1, np.log(p), np.log(1 - p)))),
        brier=float(np.mean((p - y) ** 2)),
        accuracy=float(np.mean((p >= 0.5) == (y == 1))),
        calibration_error=float(calibration(y, p).eval("abs(mean_p - pass_rate) * n").sum() / len(y)),
    )


def calibration(y, p, bins=10) -> pd.DataFrame:
    f = pd.DataFrame({"y": np.asarray(y), "p": np.asarray(p)})
    f["bin"] = np.minimum((f.p * bins).astype(int), bins - 1)
    return f.groupby("bin").agg(mean_p=("p", "mean"), pass_rate=("y", "mean"), n=("y", "size")).reset_index()


def distance_bucket(y):
    return pd.cut(y, [0, 1, 3, 6, 9, 10, 15, 99], labels=False)


class DownDistance:
    """The bar to clear: the league pass rate for this down and distance."""

    def fit(self, d):
        self.mean = d.is_pass.mean()
        g = d.groupby([d.down, distance_bucket(d.ydstogo)]).is_pass.agg(["sum", "size"])
        self.table = (g["sum"] + 20 * self.mean) / (g["size"] + 20)
        return self

    def predict(self, d):
        idx = pd.MultiIndex.from_arrays([d.down, distance_bucket(d.ydstogo)])
        return self.table.reindex(idx).fillna(self.mean).to_numpy()


class Logistic:
    def __init__(self, features):
        self.features = features

    def fit(self, d):
        cats = [f for f in self.features if f in ("down", "qtr")]
        nums = [f for f in self.features if f not in cats]
        wide = [f for f in ("ydstogo", "score_differential", "half_seconds_remaining", "yardline_100") if f in nums]
        prep = ColumnTransformer([
            ("cat", OneHotEncoder(handle_unknown="ignore"), cats),
            ("num", make_pipeline(SimpleImputer(add_indicator=True), StandardScaler()), nums),
            ("bin", KBinsDiscretizer(6, encode="onehot", quantile_method="averaged_inverted_cdf"), wide),
        ])
        self.m = make_pipeline(prep, LogisticRegression(max_iter=2000)).fit(d[self.features], d.is_pass)
        return self

    def predict(self, d):
        return self.m.predict_proba(d[self.features])[:, 1]


# Chosen on the 2022-2024 seasons only (docs/EXPERIMENT.md). Play calling drifts, so recent seasons count for more.
ROUNDS = 600
HALF_LIFE = 3.0


class Boosted:
    def __init__(self, features):
        self.features = features

    def fit(self, d):
        weight = 0.5 ** ((d.season.max() - d.season) / HALF_LIFE)
        self.m = lgb.train(PARAMS, lgb.Dataset(d[self.features], d.is_pass, weight=weight), ROUNDS)
        return self

    def predict(self, d):
        return self.m.predict(d[self.features])


def predict_season(calls: pd.DataFrame, season: int, features) -> np.ndarray:
    """Score a season with a model that has only seen earlier seasons."""
    past = calls[calls.season < season]
    if past.empty:
        raise ValueError(f"no seasons before {season} to train on")
    return Boosted(features).fit(past).predict(calls[calls.season == season])


def gain_interval(d, y, p_new, p_old, reps=1000, seed=7):
    """Relative log-loss gain with a 95% interval, resampling whole games because plays in a game are related."""
    y = np.asarray(y)
    f = pd.DataFrame({"g": np.asarray(d.game_id), "a": surprisal(y, p_new), "b": surprisal(y, p_old)})
    g = f.groupby("g")[["a", "b"]].sum().to_numpy()
    rng = np.random.default_rng(seed)
    pick = rng.integers(0, len(g), (reps, len(g)))
    s = g[pick].sum(1)
    gains = 1 - s[:, 0] / s[:, 1]
    t = g.sum(0)
    return float(1 - t[0] / t[1]), *map(float, np.percentile(gains, [2.5, 97.5]))
