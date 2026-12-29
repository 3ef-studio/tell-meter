# Experiment: Tell Meter, milestones 1 and 2

Run on 2026-12-29 in one Claude session, from the [Tell Meter plan](https://github.com/3ef-studio/idea-scout/blob/main/plans/2026-11-30-tell-meter.md).

**Questions**

1. Are the free data sources good enough?
2. What does Claude build when left unchecked?

## 1. Is the free data good enough?

**Yes for post-game reports. Live data wasn't tested.**

| Check | Result |
| --- | --- |
| Coverage | 2016 to 2026, every game, 372 columns in every season |
| Duplicates | None |
| Missing values in the fields used | None, except wind (missing on up to 81% of plays, so not used) |
| Run/pass label | 54 of 54 matched a separate reading of the play text in one spot-checked game |
| Final scores | 1,379 of 1,379 match the running score |
| Freshness | The 2026 file, updated at 4 a.m. Central on Dec 29, included the Dec 28 game |
| License | CC BY 4.0: free to reuse with credit |
| Cost | $0, no account |

Limits: no personnel groupings, motion or pre-snap alignment in this file. Shotgun is as the official scorer recorded it. Botched snaps are dropped because the intended call can't be known.

### Does the model work?

Each season was scored by a model trained only on earlier seasons.

| | 2025 (35,928 calls) | 2026 to Dec 28 (30,634 calls) |
| --- | --- | --- |
| Baseline: down and distance | 65.3% right | 64.9% right |
| Final model | 75.2% right | 76.0% right |
| Log loss improvement (95% interval) | 16.6% (15.8 to 17.4) | 18.1% (17.1 to 18.9) |
| Average calibration error | 0.6 points | 0.8 points |

Formation is worth the most after the situation itself. Full results: [metrics.json](../artifacts/metrics.json) and [calibration.png](../artifacts/calibration.png).

### Does "predictability" mean anything?

- **It is partly a team trait.** A team's score in odd games correlates 0.61 with its score in even games of the same season. Leaning toward pass or run more than the league correlates 0.76.
- **One game is noisy.** A team's average so far correlates only 0.27 with its next game.

### Are the tells real?

**Season habits are. Most single-game tells are not.** This is the main finding, and it changed the product.

- In a first pass, 17% of team-games had a tell stronger than 90% of random replays. Luck alone gives 10%.
- Where a team already leaned one way, the next game leaned the same way by 6.6 points. Elsewhere it was 2.0. Removing the model's own bias in each situation barely changes that (6.5 and 2.0).
- So every tell is labeled. Of 2,748 shown: 1,041 season habits, 382 new and stronger than luck, 1,325 "could be luck". About a third of team-games show none.

A 6.6 point lean is real but modest. It isn't a betting edge, and nothing here was tested as one.

## 2. What did Claude build unchecked?

A Python package that downloads, trains, finds tells and loads, a Postgres schema, a report app (games list, game report, explainer), 18 Python tests, 9 unit tests, 6 browser runs and CI.

### Where it changed the plan by itself

| Plan | Built | Why |
| --- | --- | --- |
| Prisma | One SQL file and `pg` | Prisma's engine download is blocked in the cloud workspace, version 7 had 4 high-severity audit warnings, and the app only reads |
| ONNX model scored in the app | Scored in Python at load time | One implementation can't disagree with itself. Live mode would need the ONNX version |
| Separate calibration step | None | Already within 1 point |
| Rank tells by one-sidedness | Rank by evidence, label by trust | See the finding above |
| Tailwind, a chart library | Plain CSS | One small set of pages |

### Mistakes it made, and what caught them

- **Tell ranking let a weak old habit hide an overwhelming tell.** Caught by a test that plants a known tell.
- **Mismatched Prisma versions** (8 and 7). Caught by listing installed versions.
- **The explainer page claimed "thousands" of random replays when it is 200.** Caught on rereading, before it was built into the final app.

### What to discount

- Claude wrote the code, the tests and this report. The spot checks used separate code but the same author.
- Settings were tuned on 2022–2024, so those seasons' reports are slightly flattered. Before settings were locked, 2025 and 2026 shotgun and pass rates were looked at to explain a drift, but no model was scored on them.
- The odd/even and habit figures cover 2022–2026 together, including tuning seasons.
- Never run on Neon or Vercel, only on a local Postgres.

### Where it needed the owner

Creating the GitHub repository, which the session wasn't allowed to do.

## Next, if it continues

1. Season view (milestone 3). The habit finding suggests this is the stronger product: a team's proven habits, rather than one game's.
2. A real deployment with a nightly refresh.
3. Live mode (milestone 4): poll one real game first. Its feed is unofficial and its terms are unclear.
