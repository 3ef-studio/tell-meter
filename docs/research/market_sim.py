"""Scratch analysis behind docs/research/microbetting-odds.md. Not part of the product, and it uses no real odds.

What would the calculator have to beat? It "bets" $1 against made-up books of different strength and margin, on seasons
none of the models saw. Run from the repo root after `tell-meter fetch`: python docs/research/market_sim.py
"""
import warnings

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from tell_meter import calculator as C
from tell_meter.cli import DATA
from tell_meter.plays import SEQUENCE, SITUATION, build_calls, load_raw
from tell_meter.train import Boosted, DownDistance, clip, metrics

warnings.filterwarnings("ignore")
SEASONS = (2025, 2026)


def before_formation(d, x, season):
    """The calculator's overall answer, as in calculator.test: it doesn't know the formation yet."""
    past, now = x[x.season < season], x[x.season == season].reset_index(drop=True)
    formula, trees = C.fit_formula(past, "pass"), C.fit_trees(d[d.season < season], "pass")
    both = {}
    for look, gun in (("shotgun", 1.0), ("under", 0.0)):
        z = now.assign(shotgun=gun, look=look)
        z["raw_pass"] = C.raw_score(trees, z[C.FEATURES["pass"]].to_numpy(float))
        for name in C.LEANS["pass"][1:]:
            z[name] = C._lean_for_look(x[x.season == season], now, name, look)
        both[look] = C.apply_formula(z, formula, "pass")
    g = C.apply_formula(now, C.fit_formula(past, "shotgun"), "shotgun")
    return now, g * both["shotgun"] + (1 - g) * both["under"]


def bet(p, book, y, hold, close_only=False):
    """$1 on whichever side the model says is worth more than its price. Returns who was bet, profit, claimed value."""
    q_pass, q_run = book / (1 - hold), (1 - book) / (1 - hold)
    ev_pass = np.where(q_pass < 0.99, p / q_pass - 1, -1)
    ev_run = np.where(q_run < 0.99, (1 - p) / q_run - 1, -1)
    side, ev = (ev_pass >= ev_run).astype(int), np.maximum(ev_pass, ev_run)
    k = ev > 0
    if close_only:
        k &= (book >= 0.25) & (book <= 0.75)
    return k, np.where(side == y, 1 / np.where(side == 1, q_pass, q_run) - 1, -1.0), ev


def by_game(games, value, reps=2000, seed=7):
    """Mean per row with a 95% interval, resampling whole games."""
    g = pd.DataFrame({"g": np.asarray(games), "v": value}).groupby("g").v.agg(["sum", "size"]).to_numpy()
    s = g[np.random.default_rng(seed).integers(0, len(g), (reps, len(g)))].sum(1)
    return g[:, 0].sum() / g[:, 1].sum(), *np.percentile(s[:, 0] / s[:, 1], [2.5, 97.5])


def loss(y, p):
    return -np.log(np.where(y == 1, clip(p), 1 - clip(p)))


def logit(p):
    return np.log(clip(p) / (1 - clip(p)))


def main():
    calls = build_calls(load_raw(range(2016, max(SEASONS) + 1), DATA))
    d = C.spots(calls)
    x = C.scored(d, range(C.FIRST_LEAN_SEASON, max(SEASONS) + 1))
    for s in SEASONS:
        now, p = before_formation(d, x, s)
        y, c, past = now.is_pass.to_numpy(), calls[calls.season == s].reset_index(drop=True), calls[calls.season < s]
        extra = pd.read_parquet(DATA / f"pbp_{s}.parquet", columns=["game_id", "play_id", "qb_scramble", "play_type"])
        m = now[["game_id", "play_id"]].merge(extra, on=["game_id", "play_id"])
        print(f"\n{s}: {len(y):,} calls, {now.game_id.nunique()} games, calculator log loss {metrics(y, p)['log_loss']:.4f}, "
              f"scrambles {m.qb_scramble.mean():.1%}, wiped out by penalty {(m.play_type == 'no_play').mean():.1%}")
        books = {"weak: down and distance": DownDistance().fit(past).predict(c),
                 "fair: full situation": Boosted(SITUATION).fit(past).predict(c),
                 "strong: situation and earlier calls": Boosted(SITUATION + SEQUENCE).fit(past).predict(c)}
        for name, b in books.items():
            diff = loss(y, b) - loss(y, p)
            gain = by_game(now.game_id, diff)
            per_game = pd.Series(diff).groupby(now.game_id.to_numpy()).mean()
            need = (2.8 * per_game.std() / abs(per_game.mean())) ** 2
            w = LogisticRegression(C=1e6).fit(np.c_[logit(b), logit(p)], y).coef_[0]
            print(f"  {name}: log loss {metrics(y, b)['log_loss']:.4f}, calculator better by {gain[0]:+.4f} "
                  f"({gain[1]:+.4f} to {gain[2]:+.4f}), games to see that {need:.0f}, blend weights book {w[0]:.2f} model {w[1]:.2f}")
            for hold in (0, 0.05, 0.08):
                for close in (False, True):
                    k, profit, ev = bet(p, b, y, hold, close)
                    r = by_game(now.game_id[k], profit[k])
                    print(f"    hold {hold:.0%}{' close prices' if close else '':13} bets {k.sum():6,} return {r[0]:+.1%} "
                          f"({r[1]:+.1%} to {r[2]:+.1%}) claimed {ev[k].mean():+.1%} spread {profit[k].std():.2f}")
    print("\n$20 bankroll, even-money bets, share that can no longer place the stake")
    rng = np.random.default_rng(7)
    for edge in (-0.05, 0.0, 0.05):
        for stake in (1, 5):
            r, bust, out = np.full(20000, 20.0), np.zeros(20000, bool), []
            for n in range(1, 1001):
                bust |= r < stake
                r += np.where(bust, 0, np.where(rng.random(20000) < (1 + edge) / 2, stake, -stake))
                if n in (100, 1000):
                    out.append(f"{n} bets {(bust | (r < stake)).mean():.0%}")
            print(f"  return {edge:+.0%} stake ${stake}: {', '.join(out)}")


if __name__ == "__main__":
    main()
