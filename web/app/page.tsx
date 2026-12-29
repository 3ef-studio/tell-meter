import Link from "next/link";
import { gamesInWeek, weeks } from "@/lib/data";
import { teamName, weekName } from "@/lib/teams";

export default async function Home({ searchParams }: PageProps<"/">) {
  const query = await searchParams;
  const all = await weeks();
  if (all.length === 0) {
    return <p className="empty">No games are loaded yet. Run <code>tell-meter load</code>, then reload this page.</p>;
  }
  const seasons = [...new Set(all.map((w) => w.season))];
  const season = seasons.find((s) => String(s) === query.season) ?? seasons[0];
  const inSeason = all.filter((w) => w.season === season);
  const current = inSeason.find((w) => String(w.week) === query.week) ?? inSeason[inSeason.length - 1];
  const games = await gamesInWeek(season, current.week);

  return (
    <>
      <h1>Which offenses gave their calls away?</h1>
      <p className="lede">
        Before every snap, a model guesses run or pass from what the defense can see. The number beside each team is how
        easy its offense was to read, from 0 to 100. Pick a game to see its tells.
      </p>
      <nav aria-label="Season" className="picks seasons">
        {seasons.map((s) => (
          <Link key={s} href={`/?season=${s}`} aria-current={s === season ? "page" : undefined}>{s}</Link>
        ))}
      </nav>
      <nav aria-label="Week" className="picks weeks">
        {inSeason.map((w) => (
          <Link
            key={w.week} href={`/?season=${season}&week=${w.week}`} aria-label={weekName(season, w.week, w.phase)}
            aria-current={w.week === current.week ? "page" : undefined}
          >
            {w.week}
          </Link>
        ))}
      </nav>
      <h2 className="week-title">{weekName(season, current.week, current.phase)}, {season} season</h2>
      <ul className="games">
        {games.map((g) => (
          <li key={g.id}>
            <Link href={`/game/${g.id}`}>
              {([[g.away, g.awayScore, g.awayScorePct], [g.home, g.homeScore, g.homeScorePct]] as const).map(
                ([team, points, score]) => (
                  <span key={team} className="line">
                    <span className="line-team">{teamName(team)}</span>
                    <span className="line-points">{points}</span>
                    <span className="mini" aria-hidden="true"><i style={{ width: `${score ?? 0}%` }} /></span>
                    <span className="line-score" aria-label={`predictability ${score}`}>{score}</span>
                  </span>
                ),
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
