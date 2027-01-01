# Experiment: Tell Meter, milestones 1 to 4

Run on 2026-12-29 with Claude, from a plan written by [Idea Forge](https://3ef.studio/portfolio/idea-forge), a set of agents that finds and plans project ideas.

Who decided what is in the [decision log](DECISIONS.md).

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
- Deployed to Vercel and Neon later the same day. Two things went wrong first: the database address had extra text around it, and the job that loads the games had not been written.

### Where it needed the owner

Creating the GitHub repository, which the session wasn't allowed to do.

## 3. Season view (milestone 3)

Every number here comes from `tell-meter impact`, saved in [impact.json](../artifacts/impact.json), or `tell-meter load`.

### Does being easy to read hurt an offense?

**Not measurably over a season. Slightly on single plays.**

- Across 160 team seasons (2022 to 2026), what a team gives away beyond its situations has a correlation of 0.07 with its expected points per call. The 95% range is -0.08 to 0.22, so a weak link either way can't be ruled out.
- For the same call type, down, distance and field position, a run the model saw coming 10 points more clearly gained 0.014 fewer expected points (range 0.011 to 0.017). For passes it was 0.005 (0.001 to 0.009).
- This is a pattern, not proof of a cause. Good offenses may be able to afford being predictable.

### Why the ranking isn't the plain share guessed

Teams that trail face obvious passing downs. How guessable a team's situations are correlates -0.53 with how well it plays, so the plain share partly measures losing. Teams are ranked by the share guessed minus what a team following league habits would give up in the same spots.

The margin matters: in 2026, 11 of 32 teams are clearly different from zero. The page shows it for every team.

### Are season habits real?

**Yes, much more so than single-game tells.**

- About 57 are listed per season. If every team simply followed the model, luck would list about 3.
- Of the 268 leans visible in weeks 1 to 8, 92% pointed the same way afterwards. They shrank from 14 points to 9. These overlap, because one habit can show up in several situations.
- The model is slightly off in some situations for every team. That shared error is removed first, so it can't pass for a habit.

These bars were set after looking at 2022 to 2026 together, so treat the exact counts as a little flattering. The luck figure and the before-and-after check are the evidence.

## 4. Calculator (milestone 4, replacing live mode)

The plan's milestone 4 was a live meter fed by an unofficial ESPN feed. The owner proposed a calculator instead: a person enters the situation, and the prediction uses everything known before the game. It costs nothing to run and depends on no live source.

Results are from `tell-meter calculator`, saved in [calculator.json](../artifacts/calculator.json). Each season was tested with nothing from that season except the team's own earlier games.

| | 2025 | 2026 to Dec 28 |
| --- | --- | --- |
| Baseline: down and distance | 65.3% right | 64.9% right |
| Calculator, typical team | 74.5% | 75.4% |
| Calculator, with the team's habits | 74.9% | 75.6% |
| Calculator, before the formation shows | 71.4% | 71.6% |

- **A person's inputs are enough.** It needs down, distance, field position, score and the clock to the nearest minute. Timeouts, the betting line and earlier plays on the drive add little.
- **Team habits help a little everywhere and a lot in places.** They lower log loss by 1.0% in 2025 and 0.4% in 2026.
- **Formation matters most of the rest,** and it shows only seconds before the snap. So the page gives one answer for each formation, and one overall that weighs them by how likely each is.
- **The defense is shown but not used.** On 2022 to 2024, adding how good the defense is against the run and pass moved the prediction by less than 1 point on average and improved log loss by 0.03%. Play callers seem to follow their habits and the situation.
- **The odds can be taken at face value.** On 2025 and 2026, predictions of 90% or more were right 96% of the time, before the formation was known.

The model runs in the browser. The Python and browser versions give the same answers on about 100 real situations, checked by a test.

Limits: it doesn't know about injuries or new players, it ignores kneel-downs, and on 4th down it assumes the offense goes for it. Early in a season there are few games to learn habits from, so it stays close to a typical team.

### Follow the game

Added after the calculator. A person taps what happened and the yards, and the calculator sets up the next play: down, distance, ball, score, possession and an estimated clock. Punts, fumbles, penalties and kick returns are still set by hand.

- **Checked against real games.** On 94,739 plays from 2022 to 2024 where the same drive went on, it gave the true next down, distance and spot 99.6% of the time. The rest are mostly gaps or rounding in the data.
- **The clock is a guess:** 38 seconds a play, 5 after an incompletion, 10 in the last two minutes of a half. These are rounded from typical gaps in the same seasons.
- **It can log sportsbook prices** next to each prediction, with the time they were typed, for the hand-logged pilot in the [odds research](research/microbetting-odds.md). Scrambles are logged separately, because a sportsbook may count them as runs.
- **The log stays in one browser.** It downloads as a CSV file. Nothing is sent to the server.

## 5. Pass attempts before kickoff

The owner asked whether the model could predict something a sportsbook lists more often than single plays. This predicts each team's official pass attempts from earlier games, the opponent, the spread and the total: run/pass calls, times the share that are passes, times the share of those that count as attempts.

The question was whether Tell Meter's pass tendency beats a simple average. Settings were chosen on 2022 to 2024. Results are from `tell-meter attempts`, saved in [attempts.json](../artifacts/attempts.json), for 1,052 team games in 2025 and 2026 (to Dec 31).

| | Average miss, in attempts | Correlation with actual |
| --- | --- | --- |
| Recent average | 6.23 | 0.22 |
| Recent average, opponent, spread and total | 6.07 | 0.28 |
| The same three parts, with plain pass rate instead of tendency | 6.09 | 0.28 |
| Tell Meter | 6.10 | 0.29 |

**No. It beats a plain average, but not one that also knows the opponent, spread and total.** Against that bar it was 0.03 attempts worse, with a 95% range from 0.10 worse to 0.04 better. That is a tie.

- **Games vary too much.** The 80% range is about 10 attempts either side. It held 80% of 2025 games and 81% of 2026 games.
- **Knowing the play count or the pass rate would help most.** With the real pass rate filled in, the average miss falls to 4.2. With the real play count, it falls to 4.6. Both are mostly decided during the game.
- **No betting lines were tested.** There is no free source of old ones. This says nothing direct about beating a sportsbook, but a tie with a simple formula gives no reason to expect it.

Limits: it predicts teams, while sportsbooks list quarterbacks. It doesn't know about injuries or a change of quarterback. The spread and total are as recorded by nflverse, which may be later than the moment someone would bet.

## Next, if it continues

1. Polish and share (milestone 5).
2. Live mode only if a feed with clear terms turns up.
3. Compare predictions with real run/pass odds, on paper only. [Research](research/microbetting-odds.md) found no feed or past prices within $20 a month. The next step is a free check that a sportsbook shows these prices, then three games logged by hand. Needs the owner's go-ahead.
