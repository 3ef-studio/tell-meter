from pathlib import Path

import typer

from .plays import FIRST_SEASON, build_calls, download, load_raw

app = typer.Typer(no_args_is_help=True, add_completion=False)
DATA = Path(__file__).resolve().parents[2] / "data"
ARTIFACTS = Path(__file__).resolve().parents[2] / "artifacts"


@app.command()
def fetch(first: int = FIRST_SEASON, last: int = 2026, refresh: bool = False):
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


if __name__ == "__main__":
    app()
