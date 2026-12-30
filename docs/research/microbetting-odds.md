# Research: can Tell Meter be tested against real run/pass odds?

Researched 2026-12-29. No accounts were opened, nothing was bought and no bets were placed. Prices and terms change, so check them again before acting.

## Answer

**Not from a data feed within $20 a month, as far as this search found.** The market exists, but the one feed confirmed to carry it is sold to betting operators. No confirmed source of past run/pass prices was found at any price an individual can see.

**Recommended:** copy live prices by hand from a sportsbook app for three games, as a pilot. It costs $0 and answers the two questions everything else depends on: how big the sportsbook's margin is, and how good its prices are. Build nothing until it has.

Expect the odds to win. Against made-up books as well informed as our own models, the calculator lost money once a normal margin was added (see [the simulation](#what-the-simulation-shows)).

## The three options

| Option | Possible now? | Cost | What it can prove |
| --- | --- | --- | --- |
| Backtest on past odds | No confirmed source | Unknown, by quote | The most, if the data existed |
| Live paper trading, automatic | Only with an operator feed | By quote | Real value against real prices |
| **Live paper trading, by hand** | **Probably, once a visible market is confirmed** | **$0** | Margin and price quality quickly; profit only slowly |
| Simulated prices | Yes, done here | $0 | What we would need to beat. Never that we beat a sportsbook |

## Providers

"Confirmed" means the provider's own page says so. "Not found" means not found in public pages, not proof that it doesn't exist.

| Provider | Whose price | Run/pass on each play? | Past prices? | Access and cost |
| --- | --- | --- | --- | --- |
| [Sportradar feed, by nVenue](https://docs.sportradar.com/uof/introduction/market-overview-uof-and-cb/odds-by-sports/football/nfl-micro-markets-nvenue) | nVenue's model | **Confirmed.** Market 1061, "Xth drive play x - competitor play type", listed as available | Possibly, by replay (below) | Needs a bookmaker account with the feed enabled. No public price found |
| Simplebet | Its own model, now DraftKings' | Yes in the past | Not found | [Bought by DraftKings in 2024](https://casinobeats.com/2026/05/06/draftkings-micro-prediction-markets-despite-lawsuits-against-company/). No public API found |
| [OpticOdds](https://developer.opticodds.com/docs/odds-api-getting-started-guide) | Copied from 100+ sportsbooks | Not found. Its [market list](https://developer.opticodds.com/reference/get_markets) needs a key | Yes for ordinary markets. [One review](https://dino.markets/compare/opticodds-review/) (by a rival) says its documents conflict: 2 months and pre-game only, or several years | Sales quote only |
| OddsJam | Same data: a [third-party tool](https://apify.com/quickdraw/oddsjam-odds-api/output-schema) treats the OddsJam and OpticOdds APIs as one | Not found | As OpticOdds | As OpticOdds |
| [SportsDataIO](https://sportsdata.io/developers/coverages/nfl) | Copied from sportsbooks, plus a consensus line | Not found. In-play coverage names spread, moneyline and total | [From 2019](https://dino.markets/compare/sportsdataio-review/), ordinary markets | Free trial has scrambled values. Personal plan reported at $99 a month, a day late |
| [The Odds API](https://the-odds-api.com/sports-odds-data/betting-markets.html) | Copied from sportsbooks | **No.** Nothing at drive or play level is listed | [Every 5 minutes](https://the-odds-api.com/liveapi/guides/v4/), too slow for single plays | Free tier; paid from [about $30 a month](https://sharpapi.io/compare/sports-data-apis) |
| [OddsPapi](https://oddspapi.io/blog/historical-odds-api/) | Copied from sportsbooks and exchanges | **Not checked.** Best free lead | It says it keeps every price change, free for finished games | [250 free requests a month](https://oddspapi.io/blog/odds-api-pricing-2026-comparison/) |
| [TheRundown](https://therundown.io/api) | Copied from 30+ books | Not found | Not checked | Free key; real-time plans from $599 a month |
| [Novig](https://sportsapis.dev/novig-api) | An exchange: customers' own offers | Not found | Trades are listed per market | Read-only key reported free |
| [Underdog](https://gamingamerica.com/news/1110313/underdog-offers-live-nfl-drive-markets-micro-bets-face-further-scrutiny) | Prediction market | No. Whole drives only (touchdown, punt and so on) | Not found | Not checked |

Kalshi and Polymarket: this search found game, prop and season markets, but no run/pass market.

### Provider odds are not sportsbook odds

- **A model price** (nVenue, Simplebet) is what a supplier thinks is fair, sometimes with margin added. nVenue's own announcement says [operators can tailor the margin](https://moomoo.com/hant/news/post/44220611/nvenue-s-live-micro-betting-markets-to-be-offered-through).
- **A retail price** is what a customer could have taken: supplier price, plus that book's margin, limits and delay.
- Beating market 1061 would show Tell Meter is better than nVenue's model. It would not show that a bet was available at that price.

### Sportradar's replay service

It is a testing tool for clients, not a data shop. [Its page](https://docs.sportradar.com/uof/replay-server) says games older than 48 hours can be replayed, that games over 2 years old may be removed, and that a client may be able to replay games it had no access to. Three catches:

- It needs feed credentials, so it doesn't get round the access problem.
- The odds may not match what a given client would have received.
- Replay runs at 10 times speed by default and shortens gaps to 10 seconds. The page doesn't say whether original times are kept, or whether nVenue's markets are included. Both matter.

### Speed

No published delay for market 1061 was found. OpticOdds claims [under 800 milliseconds](https://opticodds.com/sports-betting-api) for its own service. For a paper test, being fast matters less than proving each price was seen before the snap.

### Rules and terms

- **Don't scrape.** [DraftKings' terms](https://sportsbook.draftkings.com/legal/co-terms-of-use) forbid collecting information by automated means. Other books weren't checked. Hand-copying a few prices for private notes is different in kind, but read the app's terms first. This isn't legal advice.
- **The market may shrink.** The NFL told teams it wants to limit or [prohibit some props](https://igamingbusiness.com/sports-betting/nfl-prop-bets-memo-issued-state-regulators/), including bets one person can decide on one play. Bills in [New Jersey and Pennsylvania](https://gamingamerica.com/news/1110313/underdog-offers-live-nfl-drive-markets-micro-bets-face-further-scrutiny) would ban micro bets. In October 2026 the federal regulator [paused some basketball micro contracts](https://www.legalsportsreport.com/283537/cftc-pauses-novig-prophetx-micro-contracts/) at Novig.

## What the simulation shows

[`market_sim.py`](market_sim.py) lets the calculator bet $1 against three made-up books, on 2025 and 2026 calls that no model had trained on. It uses the calculator's answer from before the formation shows, because that is roughly when a person could bet. **These books are ours, not real ones.**

Margin is the share of money the book keeps. For scale, -110 on both sides is about 4.5%, and -120 on both sides is about 8.3%. No reliable figure for run/pass markets was found.

| Made-up book | Book's log loss (2025, 2026) | Return at 5% margin | Return at 8% margin |
| --- | --- | --- | --- |
| Weak: down and distance only | 0.587, 0.585 | +31.8%, +31.4% | +32.9%, +31.4% |
| Fair: the full situation | 0.521, 0.515 | -1.9%, -8.0% | -4.5%, -11.6% |
| Strong: also earlier calls on the drive | 0.514, 0.508 | -3.9%, -10.8% | -6.9%, -14.3% |

The calculator scored 0.525 and 0.520. Lower is better.

1. **The big win is an illusion.** A +30% return only shows that down and distance is a poor book. Any backtest against a book we invent can be made to look like this.
2. **The calculator isn't our best model for this job.** The fair and strong books beat it on both seasons. The calculator uses only what a person can type in. A market test should use a model that also sees the betting line, timeouts and earlier calls.
3. **Claimed value can't be trusted.** Against the fair book the model thought its bets were worth about +20%, and they lost. Betting wherever two models disagree mostly picks out our own mistakes. Long shots are the worst.
4. **There is some independent information.** Betting only when the book had each side between 25% and 75%, returns against the fair book at zero margin were +4.7% and +4.6%. At 5% they were +1.3% and +1.1%, too close to zero to call. At 8% they were -1.3% and -0.1%.

So whether an edge exists depends on the real margin and the real book's quality. Neither is known.

### How much evidence is enough?

- **Profit is slow to prove.** Showing a true 5% return takes about 3,600 bets at near-even prices.
- **Comparing probabilities is faster.** Remove the margin from the price, then compare log loss on every call, bet or not. Gaps the size of those above need about 20 to 115 fully logged games, at about 127 calls each.
- **Margin is visible at once.** One pair of prices gives it.

### The $20 bankroll

It suits a demonstration, not a measurement. With **fair** even-money bets, a $5 stake can no longer be placed after 100 bets in 69% of runs. At $1 it is 5%. Even with a real 5% edge, $5 stakes run out in 55% of runs.

Keep the $20 and $5 rules as a side story. Judge the model on flat $1 bets that never run out, and on log loss.

## Traps to settle before any test

- **Scrambles.** Tell Meter counts a quarterback scramble as a pass, because a pass was called. Official statistics count it as a run, and a sportsbook probably settles on those. Scrambles are 3.0% to 3.4% of calls, enough to matter against a 5% margin. Score the test by the sportsbook's rule, and adjust the prediction to match.
- **Penalties.** About 4% of calls are wiped out by a penalty. Record whether the bet is void or carries over.
- **Other outcomes.** On 4th down the market may include punts and field goals. Leave out 4th down at first.
- **Formation.** It shows seconds before the snap, perhaps after betting closes. Save the prediction made before it.
- **Order.** Save our prediction before looking at the price, and the price before the snap. The app and the broadcast have different delays, so use the last price shown before the market locks.
- **Picking plays.** Choose which plays to log by a fixed rule, such as every 1st and 2nd down in the first half. Never by how interesting the price looks.

## Recommended next steps

Each step needs the owner's go-ahead, and each can end the idea cheaply.

1. **Find the market (about an hour, $0).** Look during a game for run/pass prices in a sportsbook app available where you live. Read its rules on scrambles, penalties and automated access. Separately, a free OddsPapi key would show whether it lists any play-level NFL market. *Stop if neither shows one.*
2. **Pilot three games by hand ($0).** For each play: game, quarter, clock, down, distance, our prediction, both prices, time, result. The calculator's Follow the game section records all of this. *Stop if the margin is above about 8%, or if prices lock too early to log.*
3. **Choose the model and write the rules down,** before the main test. Use 2022 to 2024 only, as [CLAUDE.md](../../CLAUDE.md) requires.
4. **Main test, over a season.** The first question is whether adding our prediction to the sportsbook's improves it. The second is flat $1 return after margin. The $20 bankroll is third.
5. **Ask for quotes only if step 4 looks good.** Ask nVenue, Sportradar and OpticOdds: Do you have past NFL play-type prices? With original times? For which sportsbooks? May a private research project use them, at what price?

## What wasn't verified

- Whether any sportsbook shows run/pass prices today, or shows them without an account. Older articles give examples; none was seen first-hand.
- How any sportsbook settles scrambles and penalties on this market.
- The real margin. The only prices found were examples in articles.
- Contents of market lists that need a key: OpticOdds, OddsPapi, TheRundown, SportsGameOdds and Novig.
- Several prices come from comparison sites, some run by competitors.
- Genius Sports and BoltOdds turned up but weren't examined closely.
