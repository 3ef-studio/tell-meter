# CLAUDE.md: Tell Meter

An experiment by 3EF Studio. Read [docs/EXPERIMENT.md](docs/EXPERIMENT.md) first: it holds the questions, results, decisions and what comes next.

## Layout

- `model/`: Python. Downloads nflverse data, trains the model, finds tells, writes Postgres. **All calculations live here.**
- `db/schema.sql`: the whole schema. `tell-meter load` applies it.
- `web/`: Next.js. Reads Postgres and words the report. It never recalculates a prediction or a tell.
- `artifacts/`: the milestone 1 results, written by `tell-meter evaluate`. `web/lib/metrics.json` is a short copy: update both together.

## Rules

- **No peeking.** Features use only what is known before the snap. A season is scored only by models trained on earlier seasons. Season history in a tell uses earlier games only. Tests guard all three.
- **Tune on 2022–2024 only.** 2025 and 2026 are the test. Don't pick settings by looking at them.
- **Don't oversell a tell.** Keep the habit, new and luck labels. A change to tell detection must keep `test_chance_is_honest_when_there_is_nothing_to_find` passing.
- **Loading replaces whole seasons.** It refuses a database that isn't local unless you pass `--allow-remote`.
- Keep the nflverse credit in the footer: the license requires it.
- Milestones 3 and later need the owner's go-ahead.

## Checks

`pytest -q model`, and in `web/`: `npm run typecheck`, `npm test`, `npm run build`. After changing pages, also `npm run test:e2e` against a loaded database.
