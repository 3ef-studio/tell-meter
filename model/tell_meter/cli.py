from pathlib import Path

import typer

from .plays import FIRST_SEASON, build_calls, current_season, download, load_raw

app = typer.Typer(no_args_is_help=True, add_completion=False)
DATA = Path(__file__).resolve().parents[2] / "data"
ARTIFACTS = Path(__file__).resolve().parents[2] / "artifacts"


@app.command()
def fetch(first: int = FIRST_SEASON, last: int = current_season(), refresh: bool = False):
    """Download nflverse play-by-play. --refresh fetches files again (the current season changes nightly)."""
    for s in range(first, last + 1):
        p = download(s, DATA, refresh)
        typer.echo(f"{s}: {p.stat().st_size / 1e6:.1f} MB")


@app.command()
def evaluate(seasons: list[int] = [2025, 2026]):
    """Milestone 1: test each season with models trained only on earlier ones."""
    from .evaluate import evaluate as run, write_report

    calls = build_calls(load_raw(range(FIRST_SEASON, max(seasons) + 1), DATA))
    results = [run(calls, s) for s in seasons]
    write_report(results, ARTIFACTS)
    for r in results:
        typer.echo(f"\n{r['season']}: {r['plays']:,} plays, {r['games']} games, through {r['through']}")
        for name, m in r["models"].items():
            g = m.get("gain_vs_baseline")
            gain = f"  gain {g[0]:.1%} ({g[1]:.1%} to {g[2]:.1%})" if g else ""
            typer.echo(f"  {name:36} log loss {m['log_loss']:.4f}  accuracy {m['accuracy']:.1%}  "
                       f"calibration error {m['calibration_error']:.1%}{gain}")


@app.command()
def impact(first: int = 2022, last: int = current_season()):
    """Milestone 3: does being easy to read cost points, and do season habits hold up?"""
    import json

    from .load import finished, score
    from .season import habits_by_chance, habits_hold_up, impact as run, season_habits

    raw = load_raw(range(FIRST_SEASON, last + 1), DATA)
    d = score(build_calls(raw), range(first, last + 1))
    d = d[d.game_id.isin(finished(raw))].reset_index(drop=True)
    out = run(d)
    out["habits_per_season"] = round(len(season_habits(d)) / d.season.nunique(), 1)
    out["habits_per_season_by_chance"] = round(habits_by_chance(d), 1)
    out["habits_hold_up"] = habits_hold_up(d)
    text = json.dumps(out, indent=2) + "\n"
    (ARTIFACTS / "impact.json").write_text(text)
    typer.echo(text)


@app.command()
def calculator(season: int = current_season(), tests: list[int] = [2025, 2026]):
    """Milestone 4: test the calculator on unseen seasons, then write the model file the site and loader use.

    Run it once before each season. Also writes the answers the browser code is checked against.
    """
    import json

    from . import calculator as c

    calls = build_calls(load_raw(range(FIRST_SEASON, max(season, *tests) + 1), DATA))
    d = c.spots(calls)
    x = c.scored(d, range(c.FIRST_LEAN_SEASON, max(tests) + 1))
    results = [c.test(d, x, s) for s in tests]
    (ARTIFACTS / "calculator.json").write_text(json.dumps(results, indent=2) + "\n")
    model = c.build(calls, season, results)
    c.FILE.write_text(json.dumps(model, separators=(",", ":")) + "\n")
    c.write_examples(model, calls)
    for r in results:
        typer.echo(json.dumps(r))


@app.command()
def attempts(seasons: list[int] = [2025, 2026]):
    """Predict each team's pass attempts before kickoff, and compare with what happened in unseen seasons."""
    import json

    from .attempts import run

    out = run(DATA, seasons, download)
    (ARTIFACTS / "attempts.json").write_text(json.dumps(out, indent=2) + "\n")
    both = out["together"]
    typer.echo(f"{both['team_games']:,} team games, through {both['through']}")
    for name, m in both["models"].items():
        typer.echo(f"  {name:26} misses by {m['average_miss']:.2f} on average  correlation {m['correlation']:.2f}")
    for name, g in both["tell_meter_gain_over"].items():
        typer.echo(f"  tell_meter vs {name:26} {g['attempts']:+.3f} attempts closer ({g['interval'][0]:+.3f} to "
                   f"{g['interval'][1]:+.3f})")


@app.command()
def load(first: int = 2022, last: int = current_season(), allow_remote: bool = False):
    """Score finished games, find the tells, rank the teams and write everything to DATABASE_URL.

    All shown seasons are loaded together, because the 0-100 score compares each game with every other.
    """
    import os

    from .load import check_target, load as run

    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        raise SystemExit("Set DATABASE_URL first.")
    check_target(url, allow_remote)
    raw = load_raw(range(FIRST_SEASON, last + 1), DATA)
    typer.echo(run(raw, build_calls(raw), range(first, last + 1), url))


if __name__ == "__main__":
    app()
