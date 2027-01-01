# CLAUDE.md: Tell Meter

An experiment by 3EF Studio. Read [docs/EXPERIMENT.md](docs/EXPERIMENT.md) first: it holds the questions, results, decisions and what comes next.

## Layout

- `model/`: Python. Downloads nflverse data, trains the model, finds tells, writes Postgres. **All calculations live here.**
- `db/schema.sql`: the whole schema. `tell-meter load` applies it.
- `web/`: Next.js. Reads Postgres and words the report. It never recalculates a prediction or a tell.
- `artifacts/`: saved results. `tell-meter evaluate` writes `metrics.json`, and `web/lib/metrics.json` is a short copy. `tell-meter impact` writes `impact.json`, and `web/lib/impact.json` is a full copy. Update each pair together. `tell-meter attempts` writes `attempts.json`, which the site doesn't use.
- The calculator is the one exception to "the site never recalculates": it evaluates `web/lib/calculator.json` in the browser. `model/tell_meter/calculator.py` is the reference, and `web/tests/calculator.test.ts` checks that both give the same answers. Run `tell-meter calculator` before each season, and never edit its files by hand. `web/lib/calculator-tests.json` is a short copy of `artifacts/calculator.json`.

## Rules

- **No peeking.** Features use only what is known before the snap. A season is scored only by models trained on earlier seasons. Season history in a tell uses earlier games only. Tests guard all three.
- **Tune on 2022–2024 only.** 2025 and 2026 are the test. Don't pick settings by looking at them.
- **Don't oversell a tell.** Keep the habit, new and luck labels. A change to tell detection must keep `test_chance_is_honest_when_there_is_nothing_to_find` passing.
- **Loading replaces whole seasons.** It refuses a database that isn't local unless you pass `--allow-remote`.
- Keep the nflverse credit in the footer: the license requires it.
- **Rank teams by `gap`, not the plain share guessed,** and keep the margin visible. The plain share partly measures losing.
- **Never push to `main`.** Work on a branch and open a pull request. The owner merges it, and merging puts the site live.
- New tables or columns appear only after the **Load games** workflow runs, so pages must cope until then.
- Milestones 5 and later need the owner's go-ahead.
- **Record decisions in [docs/DECISIONS.md](docs/DECISIONS.md)** under whoever made them. Never credit the owner with a choice they didn't make or approve.

## Checks

`pytest -q model`, and in `web/`: `npm run typecheck`, `npm test`, `npm run build`. After changing pages, also `npm run test:e2e` against a loaded database.
