# Tell Meter

How predictable was each NFL offense, and what gave its calls away?

**[Try it](https://web-kappa-sand-64.vercel.app)** · [Full write-up](docs/EXPERIMENT.md) · [How it works](https://web-kappa-sand-64.vercel.app/how-it-works)

Before every snap, a model estimates the chance of a pass from what the defense can see. The site then shows how easy each offense was to read, the situations where it tipped its calls, and every call drive by drive. It covers every finished game since 2022.

![Report for one game](docs/images/report.png)

## What it found

Each season is scored by a model trained only on earlier seasons.

| Run or pass guessed right | 2025 | 2026, to Dec 28 |
| --- | --- | --- |
| Down and distance only | 65.3% | 64.9% |
| Tell Meter | 75.2% | 76.0% |

- **The probabilities hold up.** On average they are within 1 point of what happened ([chart](artifacts/calibration.png)).
- **Most single-game "tells" could be luck.** Of 2,748 found, 1,325 are labeled "could be luck". This changed the product: every tell now says how far to trust it.
- **Season habits are real.** Of 268 leans visible in weeks 1 to 8, 92% pointed the same way afterwards.
- **Being easy to read didn't measurably hurt an offense over a season.** On single plays it cost a little.
- **It isn't a betting edge.** In a simulation against made-up sportsbooks as well informed as the model, it lost money once a normal margin was added ([research](docs/research/microbetting-odds.md)).

## Why I built it

It started with my [Idea Forge](https://3ef.studio/portfolio/idea-forge) agents, but I picked it because I'm interested in football and analytics. I like that run or pass is a small decision, one we could predict and analyze. I also like that there might be a way to profit from it, even if it's small. And it has helped me appreciate the game in a new way.

I was honestly surprised we got to this level of prediction. I was also surprised that being easy to read showed no clear link to how well an offense plays.

## Who did what

Claude wrote the code, the tests and the write-up. This was partly a test of what it builds with little steering. The mistakes it made, and what caught them, are [in the write-up](docs/EXPERIMENT.md#mistakes-it-made-and-what-caught-them).

<!-- PAUL: the decisions you want credited go here. Delete this note before making the repo public. -->

## How the claims are kept honest

- **No peeking.** Predictions use only what is known before the snap. Tests guard this.
- **Luck is measured.** Each game is compared with 200 random replays of itself, and a test checks that nothing is found when there is nothing to find.
- **Two versions must agree.** The calculator runs in the browser and in Python. A test compares them on about 100 real situations.
- **Known weak spots** are listed under [What to discount](docs/EXPERIMENT.md#what-to-discount).

## Layout

| Path | What it holds |
| --- | --- |
| `model/` | Python: downloads the data, trains the model, finds tells, writes Postgres |
| `web/` | Next.js site that reads Postgres |
| `db/schema.sql` | The whole database schema |
| `artifacts/` | Saved results behind the numbers above |
| `docs/` | The write-up and the odds research |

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

## License and credit

The code is under the [MIT license](LICENSE).

Play-by-play data is from [nflverse](https://github.com/nflverse/nflverse-data), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Results built from it, in `artifacts/` and `web/lib/`, need the same credit. Not affiliated with the NFL.
