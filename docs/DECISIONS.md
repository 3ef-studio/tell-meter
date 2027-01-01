# Decisions

Who decided what, and why. Paul set the questions, scope and limits. Claude wrote the code and chose the methods. Nothing here is credited to Paul unless he said it or approved it.

All of it happened on December 29, 2026, except the first two rows and those marked January 1, 2027.

## Paul's decisions

| Decision | Why | What happened |
| --- | --- | --- |
| Build this one, from the first batch of ideas his agents produced | He's interested in football and analytics, and run or pass is a small, checkable decision | It became its own project |
| Pay for data only if it costs under $20 a month | Try low-cost options first | Everything runs on free data |
| Set two questions: is free data good enough, and what does Claude build when left unchecked? | To learn something even if the product failed | [Both have answers](EXPERIMENT.md) |
| Approve the work in stages: milestones 1 and 2, then 3, then 4 | To look at results before going further | The findings from milestone 2 were in hand before the season view was approved |
| Replace the planned live feed with a calculator | The only free live feed was unofficial. A person can enter the situation instead | It costs nothing to run, and it's right about 3 in 4 times once the formation is known |
| Test the model against sportsbook odds, not just its own accuracy | Being right often isn't the same as being useful | [Research](research/microbetting-odds.md) found no affordable source of real odds. Against made-up books as well informed as the model, it lost money after a normal margin |
| Keep that test on paper, with no real bets | To measure value without risking money | Real odds are still untested |
| Follow a live game by hand, and log odds next to each prediction | It gets real prices without paying for a feed | Built. No games logged yet |
| Require a pull request before anything goes live | Milestone 3 reached the live site before he knew it had been pushed | Now a rule in [CLAUDE.md](../CLAUDE.md) |
| Look beyond single plays, to results, scorers or totals (January 1, 2027) | Prices on single plays are hard to find | Claude suggested starting with pass attempts |
| Build the simple pass-attempts version and compare predicted with actual (January 1, 2027) | Claude proposed it over a full game simulation, and Paul approved it | [It tied a simple formula](EXPERIMENT.md#5-pass-attempts-before-kickoff) |

## Claude's decisions

Made while building. Paul approved the milestones, not each of these choices.

| Decision | Why |
| --- | --- |
| LightGBM, with two simpler models to beat | Down and distance alone sets the bar any useful model has to clear |
| Score each season with a model trained only on earlier ones | So no result can leak backward |
| Label every tell as a season habit, new, or possibly luck | Testing showed most single-game tells could be chance |
| Rank tells by evidence, not by how one-sided they look | One-sided patterns in a few plays are often luck |
| Rank teams by what they give away beyond their situations | The plain share guessed partly measures losing, because trailing teams face obvious passing downs |
| Score plays in Python when games load, not in the app | One version can't disagree with itself |
| One SQL file instead of Prisma, and plain CSS instead of Tailwind | Prisma's engine couldn't be downloaded in the cloud workspace, and the site is small |
| No separate calibration step | The probabilities were already within 1 point on average |
| Give one answer per formation in the calculator, plus one overall | Formation shows only seconds before the snap |
| Show the defense, but leave it out of the prediction | Adding it improved the model's error by only 0.03% |
| Measure pass tendency without the formation (January 1, 2027) | Using shotgun more often is part of passing more, so counting it would hide the habit |
| Judge pass attempts against an average that also knows the opponent, spread and total (January 1, 2027) | Beating a plain average alone would flatter the model |

Several of these changed the written plan without asking first. They're listed with the mistakes Claude made, and what caught them, in the [write-up](EXPERIMENT.md#where-it-changed-the-plan-by-itself).

## Adding to this log

Add a row when a decision changes what gets built or how a result is judged. Put it under the person who made it. If Claude suggested something and Paul approved it, say both.
