# Tell Meter

How predictable was each NFL offense, and what gave its calls away?

Before every snap, a model estimates the chance of a pass from what the defense can see. The report for each finished game since 2022 shows how easy each offense was to read, the situations where it tipped its calls, and every call drive by drive.

![Report for one game](docs/images/report.png)

This is an experiment by 3EF Studio. Questions, results and decisions: [docs/EXPERIMENT.md](docs/EXPERIMENT.md).

## Run it

You need Python 3.11+, Node 22 and Postgres. No accounts or API keys.

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -e "model[dev]"
tell-meter fetch                 # about 235 MB from nflverse
tell-meter evaluate              # milestone 1: test the model

createdb tell_meter
export DATABASE_URL="postgresql://localhost:5432/tell_meter"
tell-meter load                  # milestone 2: score games and find tells

cd web && npm install && npm run dev
```

After new games, run `tell-meter fetch --first 2026 --refresh`, then `tell-meter load`.

## Credit

Play-by-play data from [nflverse](https://github.com/nflverse/nflverse-data), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Not affiliated with the NFL.
