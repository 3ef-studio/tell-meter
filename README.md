# Tell Meter

How predictable was each NFL offense, and what gave its calls away?

Before every snap, a model estimates the chance of a pass from what the defense can see. The report for each finished game since 2022 shows how easy each offense was to read, the situations where it tipped its calls, and every call drive by drive.

![Report for one game](docs/images/report.png)

A season page ranks the teams, shows whether being easy to read costs them, and lists each team's habits.

A calculator gives the chance of a run or pass for any situation, using each team's habits up to its next game. It can also follow a live game: say what happened, and it sets up the next play.

This is an experiment by 3EF Studio. Questions, results and decisions: [docs/EXPERIMENT.md](docs/EXPERIMENT.md).

## Run it

You need Python 3.11+, Node 22 and Postgres. No accounts or API keys.

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -e "model[dev]"
tell-meter fetch                 # about 235 MB from nflverse
tell-meter evaluate              # test the model
tell-meter impact                # does being easy to read cost points?
tell-meter calculator            # rebuild the calculator, once before each season

createdb tell_meter
export DATABASE_URL="postgresql://localhost:5432/tell_meter"
tell-meter load                  # score games, find tells, rank teams

cd web && npm install && npm run dev
```

After new games, run `tell-meter fetch --first 2026 --refresh`, then `tell-meter load`.

## Host it

- **Vercel:** set the root directory to `web` and `DATABASE_URL` to a Postgres connection string. It must start with `postgresql://`, with no `psql` command or quotes around it. Redeploy after changing it.
- **Data:** add the same value as an Actions secret named `DATABASE_URL`. The [load workflow](.github/workflows/load.yml) then refreshes the games each morning from September to February. To load the first time, run it by hand from the Actions tab.

## Credit

Play-by-play data from [nflverse](https://github.com/nflverse/nflverse-data), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Not affiliated with the NFL.
