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
- **It doesn't predict pass attempts better than a simple formula.** Both miss by about 6 a game ([details](docs/EXPERIMENT.md#5-pass-attempts-before-kickoff)).

## Why I built it

It started with my [Idea Forge](https://3ef.studio/portfolio/idea-forge) agents, but I picked it because I'm interested in football and analytics. I like that run or pass is a small decision, one we could predict and analyze. I also like that there might be a way to profit from it, even if it's small. And it has helped me appreciate the game in a new way.

I was honestly surprised we got to this level of prediction. I was also surprised that being easy to read showed no clear link to how well an offense plays.

## Who did what

I set the questions, the scope and the limits. Claude wrote the code, the tests and the write-up, and chose the methods.

**My calls**

- **A calculator instead of a live feed.** The only free feed was unofficial. Letting a person enter the situation costs nothing and needs no feed.
- **Test it against sportsbook odds.** Being right often isn't the same as being useful.
- **On paper only.** No real bets.
- **Two questions from the start:** is free data good enough, and what does Claude build when left unchecked?
- **Limits:** no more than $20 a month for data, and approval in stages.

**Claude's calls** include the model, testing each season only on earlier ones, labeling tells that could be luck, and ranking teams by what they give away beyond their situation. It also changed parts of the plan without asking, and made some mistakes.

The [decision log](docs/DECISIONS.md) has the full list. The [write-up](docs/EXPERIMENT.md#mistakes-it-made-and-what-caught-them) covers those mistakes and what caught them.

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
| `docs/` | The write-up, the decision log and the odds research |

## Run it

You need Python 3.11+, Node 22 and Postgres. No accounts or API keys.

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -e "model[dev]"
tell-meter fetch                 # about 235 MB from nflverse
tell-meter evaluate              # test the model
tell-meter impact                # does being easy to read cost points?
tell-meter attempts              # predict pass attempts, compare with actual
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
