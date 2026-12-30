"""The calculator: a small model for situations a person types in, plus what each team has done so far this season.

The site evaluates the model in the browser from `web/lib/calculator.json`. The loader evaluates the same file here,
so a team's habits are always measured against exactly the model that uses them.

Two steps: trees give the league's answer for a situation, then a short formula shifts it by the team's own lean in
earlier games. A third number, the chance of a shotgun snap, combines the two formations into one prediction.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from .train import HALF_LIFE, PARAMS, DownDistance, gain_interval, metrics

FILE = Path(__file__).resolve().parents[2] / "web" / "lib" / "calculator.json"
# Chosen on 2022-2024 only.
SHAPE = {**PARAMS, "num_leaves": 15, "learning_rate": 0.08}
ROUNDS = 150
SHRINK = 100  # calls' worth of "no lean" every team starts the season with
FIRST_LEAN_SEASON = 2019  # needs three earlier seasons to train on

SPOT = ["down", "ydstogo", "yardline_100", "goal_to_go", "qtr", "half_seconds_remaining", "game_seconds_remaining",
        "score_differential", "score_per_minute"]
FEATURES = {"pass": SPOT + ["shotgun"], "shotgun": SPOT}
# Team leans each formula uses. Names say what they cover: all calls, this formation, this formation on this down type.
LEANS = {"pass": ["pass", "pass_look", "pass_look_down"], "shotgun": ["shotgun", "shotgun_down"]}


def spots(calls: pd.DataFrame) -> pd.DataFrame:
    """The situation as a person would enter it, with the clock to the nearest minute."""
    d = calls.copy()
    half = (d.half_seconds_remaining / 60).round() * 60
    d["half_seconds_remaining"] = half
    d["game_seconds_remaining"] = np.where(d.qtr <= 2, half + 1800, half)
    d["score_per_minute"] = d.score_differential / (d.game_seconds_remaining / 60 + 1)
    d["shotgun"] = (d.shotgun == 1).astype(float)
    d["target_pass"], d["target_shotgun"] = d.is_pass.astype(float), d.shotgun
    d["look"] = np.where(d.shotgun == 1, "shotgun", "under")
    d["down_type"] = np.where(d.down <= 2, "early", "late")
    return d


# ---------------------------------------------------------------- the model file


def _tree(node, out):
    """Flatten a LightGBM tree. A row is [feature, threshold, left, right]; a leaf is a bare number."""
    i = len(out)
    out.append(None)
    if "leaf_value" in node:
        out[i] = round(node["leaf_value"], 5)
        return i
    if node["decision_type"] != "<=":
        raise ValueError(f"unexpected split {node['decision_type']}")
    row = [node["split_feature"], float(f"{node['threshold']:.6g}"), 0, 0]
    out[i] = row
    row[2], row[3] = _tree(node["left_child"], out), _tree(node["right_child"], out)
    return i


def fit_trees(past: pd.DataFrame, target: str) -> list:
    weight = 0.5 ** ((past.season.max() - past.season) / HALF_LIFE)
    m = lgb.train(SHAPE, lgb.Dataset(past[FEATURES[target]], past[f"target_{target}"], weight=weight), ROUNDS)
    trees = []
    for t in m.dump_model()["tree_info"]:
        nodes = []
        _tree(t["tree_structure"], nodes)
        trees.append(nodes)
    return trees


def raw_score(trees: list, x: np.ndarray) -> np.ndarray:
    """Log-odds for each row of x."""
    total = np.zeros(len(x))
    for nodes in trees:
        at = np.zeros(len(x), int)
        leaf = np.array([not isinstance(n, list) for n in nodes])
        f, t, l, r = (np.array([0 if leaf[i] else n[k] for i, n in enumerate(nodes)]) for k in range(4))
        value = np.array([n if leaf[i] else 0.0 for i, n in enumerate(nodes)], float)
        while not leaf[at].all():
            go = ~leaf[at]
            a = at[go]
            at[go] = np.where(x[go, f[a]] <= t[a], l[a], r[a])
        total += value[at]
    return total


def _sigmoid(z):
    return 1 / (1 + np.exp(-z))


# ---------------------------------------------------------------- team leans


def _cells(target: str):
    return {"pass": [], "pass_look": ["look"], "pass_look_down": ["look", "down_type"], "shotgun": [],
            "shotgun_down": ["down_type"]}[target]


def leans_before(d: pd.DataFrame, target: str) -> pd.DataFrame:
    """For every play, how far its offense leaned from the league in earlier weeks of that season."""
    d = d.assign(miss=d[f"target_{target}"] - _sigmoid(d[f"raw_{target}"]))
    out = pd.DataFrame(index=d.index)
    for name in LEANS[target]:
        key = ["season", "posteam", *_cells(name)]
        g = d.groupby([*key, "week"]).miss.agg(["sum", "size"]).reset_index()
        run = g.groupby(key)
        g["lean"] = (run["sum"].cumsum() - g["sum"]) / (run["size"].cumsum() - g["size"] + SHRINK)
        out[name] = d.merge(g[[*key, "week", "lean"]], on=[*key, "week"], how="left").lean.to_numpy()
    return out


def team_leans(d: pd.DataFrame) -> dict[str, dict[str, float]]:
    """Each team's leans over all the games given: what the calculator uses for its next one."""
    out: dict[str, dict[str, float]] = {}
    for target, names in LEANS.items():
        x = d.assign(miss=d[f"target_{target}"] - _sigmoid(d[f"raw_{target}"]))
        for name in names:
            cells = _cells(name)
            for key, g in x.groupby(["posteam", *cells]).miss:
                out.setdefault(key[0], {})[":".join([name, *key[1:]])] = round(float(g.sum() / (len(g) + SHRINK)), 5)
    return out


def defense_ranks(d: pd.DataFrame) -> dict[str, dict[str, int]]:
    """Rank 1 allows the fewest expected points per call. Shown beside the prediction, never used in it."""
    out: dict[str, dict[str, int]] = {}
    for name, is_pass in (("run", 0), ("pass", 1)):
        r = d[d.is_pass == is_pass].groupby("defteam").epa.mean().rank(method="first").astype(int)
        for team, n in r.items():
            out.setdefault(team, {})[name] = int(n)
    return out


# ---------------------------------------------------------------- fitting


def scored(d: pd.DataFrame, seasons) -> pd.DataFrame:
    """Score each season with trees that only saw earlier ones, then attach leans from earlier weeks."""
    parts = []
    for s in seasons:
        now, past = d[d.season == s].copy(), d[d.season < s]
        for target in FEATURES:
            now[f"raw_{target}"] = raw_score(fit_trees(past, target), now[FEATURES[target]].to_numpy(float))
        parts.append(now)
    x = pd.concat(parts, ignore_index=True)
    for target in LEANS:
        x[LEANS[target]] = leans_before(x, target)
    return x


def fit_formula(x: pd.DataFrame, target: str) -> dict:
    cols = [f"raw_{target}", *LEANS[target]]
    scale = x[cols].std()
    m = LogisticRegression(max_iter=1000).fit(x[cols] / scale, x[f"target_{target}"])
    w = m.coef_[0] / scale.to_numpy()
    return dict(intercept=round(float(m.intercept_[0]), 5), league=round(float(w[0]), 5),
                leans={n: round(float(v), 5) for n, v in zip(LEANS[target], w[1:])})


def apply_formula(x: pd.DataFrame, f: dict, target: str, use_team=True) -> np.ndarray:
    z = f["intercept"] + f["league"] * x[f"raw_{target}"].to_numpy()
    if use_team:
        z = z + sum(w * x[n].to_numpy() for n, w in f["leans"].items())
    return _sigmoid(z)


def test(d: pd.DataFrame, x: pd.DataFrame, season: int) -> dict:
    """One unseen season: trees, formula and leans all come from before each game."""
    past, now = x[x.season < season], x[x.season == season].reset_index(drop=True)
    fp, fs = fit_formula(past, "pass"), fit_formula(past, "shotgun")
    y = now.is_pass.to_numpy()
    with_team, league = apply_formula(now, fp, "pass"), apply_formula(now, fp, "pass", use_team=False)
    base = DownDistance().fit(d[d.season < season]).predict(now)
    # Before the formation shows: weigh both formations by how likely each is.
    trees = fit_trees(d[d.season < season], "pass")
    both = {}
    for look, gun in (("shotgun", 1.0), ("under", 0.0)):
        z = now.assign(shotgun=gun, look=look)
        z["raw_pass"] = raw_score(trees, z[FEATURES["pass"]].to_numpy(float))
        for name in LEANS["pass"][1:]:
            z[name] = _lean_for_look(x[x.season == season], now, name, look)
        both[look] = apply_formula(z, fp, "pass")
    g = apply_formula(now, fs, "shotgun")
    mixed = g * both["shotgun"] + (1 - g) * both["under"]

    def bands(p):
        clear, right = np.maximum(p, 1 - p), (p >= 0.5) == (y == 1)
        out = []
        for lo, hi in ((0.5, 0.6), (0.6, 0.75), (0.75, 0.9), (0.9, 1.01)):
            k = (clear >= lo) & (clear < hi)
            out.append(dict(low=lo, calls=int(k.sum()), right=int(right[k].sum())))
        return out

    short = lambda p: {k: round(v, 4) for k, v in metrics(y, p).items()}
    return dict(season=season, calls=len(now), baseline=short(base), league_only=short(league), with_team=short(with_team),
                before_formation=short(mixed), team_gain=[round(v, 4) for v in gain_interval(now, y, with_team, league)],
                bands=dict(before_formation=bands(mixed), with_formation=bands(with_team)))


def _lean_for_look(season: pd.DataFrame, now: pd.DataFrame, name: str, look: str) -> np.ndarray:
    """The offense's earlier lean in a formation it may not have used on this play."""
    cells = _cells(name)
    d = season.assign(miss=season.target_pass - _sigmoid(season.raw_pass))
    d = d[d["look"] == look]
    key = ["posteam", *[c for c in cells if c != "look"]]
    out = np.zeros(len(now))
    for week in now.week.unique():
        g = d[d.week < week].groupby(key).miss.agg(["sum", "size"])
        lean = (g["sum"] / (g["size"] + SHRINK)).rename("lean").reset_index()
        k = (now.week == week).to_numpy()
        out[k] = now.loc[k, key].merge(lean, on=key, how="left").lean.fillna(0).to_numpy()
    return out


def sureness(tests: list[dict], kind: str) -> list[dict]:
    """How often predictions this clear were right, over all the tested seasons."""
    rows = zip(*(t["bands"][kind] for t in tests))
    return [dict(low=r[0]["low"], right=round(sum(b["right"] for b in r) / sum(b["calls"] for b in r), 3)) for r in rows]


def build(calls: pd.DataFrame, season: int, tests: list[dict]) -> dict:
    """The file for `season`: its trees and formulas have not seen that season."""
    d = spots(calls[calls.season < season])
    x = scored(d, range(FIRST_LEAN_SEASON, season))
    return dict(season=season, sureness={k: sureness(tests, k) for k in ("before_formation", "with_formation")}, features=FEATURES, trees={t: fit_trees(d, t) for t in FEATURES},
                formula={t: fit_formula(x, t) for t in LEANS})


# ---------------------------------------------------------------- using the file


@lru_cache
def read(path: Path = FILE) -> dict:
    return json.loads(path.read_text())


def season_table(calls: pd.DataFrame, season: int, model: dict) -> list[dict]:
    d = spots(calls[calls.season == season])
    for target in FEATURES:
        d[f"raw_{target}"] = raw_score(model["trees"][target], d[FEATURES[target]].to_numpy(float))
    leans, ranks = team_leans(d), defense_ranks(d)
    games = d.groupby("posteam").game_id.nunique()
    return [dict(team=t, season=season, games=int(games[t]), leans=leans[t], run_defense=ranks[t]["run"],
                 pass_defense=ranks[t]["pass"]) for t in sorted(leans)]


def predict(model: dict, spot: dict, leans: dict[str, float]) -> dict:
    """The reference answer the browser code is tested against."""
    row = dict(spot)
    row["goal_to_go"] = float(row["ydstogo"] >= row["yardline_100"])
    row["score_per_minute"] = row["score_differential"] / (row["game_seconds_remaining"] / 60 + 1)
    when = "early" if row["down"] <= 2 else "late"

    def one(target, look):
        x = np.array([[1.0 if f == "shotgun" and look == "shotgun" else row.get(f, 0.0) for f in FEATURES[target]]])
        f = model["formula"][target]
        league = f["intercept"] + f["league"] * raw_score(model["trees"][target], x)[0]
        shift = 0.0
        for name, w in f["leans"].items():
            parts = [{"look": look, "down_type": when}[c] for c in _cells(name)]
            shift += w * leans.get(":".join([name, *parts]), 0.0)
        return float(_sigmoid(league)), float(_sigmoid(league + shift))

    out = {"shotgun": one("pass", "shotgun"), "under": one("pass", "under"), "gun": one("shotgun", None)}
    mix = [out["gun"][i] * out["shotgun"][i] + (1 - out["gun"][i]) * out["under"][i] for i in (0, 1)]
    return dict(league=dict(shotgun=out["shotgun"][0], under=out["under"][0], gun=out["gun"][0], overall=mix[0]),
                team=dict(shotgun=out["shotgun"][1], under=out["under"][1], gun=out["gun"][1], overall=mix[1]))


EXAMPLES = FILE.parents[1] / "tests" / "fixtures" / "calculator-examples.json"


def write_examples(model: dict, calls: pd.DataFrame, n=100, seed=7) -> None:
    """Real situations with this code's answers. The browser code must give the same ones."""
    d = spots(calls[calls.season == calls.season.max()]).sample(n, random_state=seed)
    d = d[d.goal_to_go == (d.ydstogo >= d.yardline_100)]
    table = {t["team"]: t["leans"] for t in season_table(calls, int(calls.season.max()), model)}
    rows = []
    for i, r in enumerate(d.itertuples()):
        spot = {k: float(getattr(r, k)) for k in ("down", "ydstogo", "yardline_100", "qtr", "half_seconds_remaining",
                                                 "game_seconds_remaining", "score_differential")}
        leans = {} if i % 10 == 0 else table[r.posteam]
        rows.append(dict(spot=spot, leans=leans, answer=predict(model, spot, leans)))
    EXAMPLES.parent.mkdir(parents=True, exist_ok=True)
    EXAMPLES.write_text(json.dumps(rows, separators=(",", ":")) + "\n")
