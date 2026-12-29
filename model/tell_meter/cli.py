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
def load(first: int = 2022, last: int = current_season(), allow_remote: bool = False):
    """Milestone 2: score finished games, find the tells and write everything to DATABASE_URL.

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
