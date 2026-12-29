import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SeasonPicks } from "@/components/SeasonPicks";
import { rankedSeasons, ranking, teamSeason } from "@/lib/data";
import { pct } from "@/lib/report";
import { along, habitHeadline, habitRates, place, points, possessive, reach, verdict } from "@/lib/season";
import { isTeam, teamName } from "@/lib/teams";

export async function generateMetadata({ params }: PageProps<"/team/[code]">): Promise<Metadata> {
  const { code } = await params;
  return { title: isTeam(code) ? teamName(code) : "Team not found" };
}

export default async function TeamPage({ params, searchParams }: PageProps<"/team/[code]">) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  if (!isTeam(code)) notFound();
  const seasons = await rankedSeasons();
  if (seasons.length === 0) {
    return <p className="empty">The rankings aren&apos;t loaded yet. Run <code>tell-meter load</code>, then reload this page.</p>;
  }
  const season = seasons.find((s) => String(s) === query.season) ?? seasons[0];
  const teams = await ranking(season);
  const team = teams.find((t) => t.team === code);
  if (!team) notFound();
  const { games, habits } = await teamSeason(season, code);
  const max = reach(games.map((g) => g.gap));

  return (
    <>
      <Link className="back" href={`/season?season=${season}`}>All teams, {season}</Link>
      <h1>{teamName(code)}</h1>
      <p className="when">{place(team.rank, teams.length)}</p>
      <SeasonPicks seasons={seasons} current={season} path={`/team/${code}`} />
      <p>{verdict(team)}</p>
      {season === seasons[0] && (
        <p className="more"><Link href={`/calculator?offense=${code}`}>Guess the {possessive(code)} next call</Link></p>
      )}

      <div className="team-cols">
        <section>
          <h2>Season habits</h2>
          {habits.length === 0 ? (
            <p>No situation stood out over the season. This offense leaned no further than luck would explain.</p>
          ) : (
            <ul className="tells">
              {habits.map((h) => {
                const r = habitRates(h);
                return (
                  <li key={h.rank} className="tell">
                    <span className="tell-situation">{h.situation}</span>
                    <p className="tell-head">
                      {habitHeadline(h)}
                      <span> The league would on {pct(r.league)}.</span>
                    </p>
                    <div className={`bar ${h.leansPass ? "pass" : "run"}`} aria-hidden="true">
                      <i style={{ width: pct(r.team) }} />
                      <b style={{ left: pct(r.league) }} />
                    </div>
                    <p className="tell-why">
                      {h.calls} calls. They leaned this way in {h.gamesLeaned} of {h.games} games.
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h2>Game by game</h2>
          <p className="note">
            How far above or below expected the {possessive(code)} calls were guessed, in points. Single games swing a lot.
          </p>
          <div className="rank-ends game-ends" aria-hidden="true"><span>Harder</span><span>Easier</span></div>
          <ol className="ranks trend">
            {games.map((g) => (
              <li key={g.id}>
                <Link href={`/game/${g.id}`}>
                  <span className="rank-n"><span className="sr">Week </span>{g.week}</span>
                  <span className="rank-team">
                    {g.atHome ? "" : "at "}{teamName(g.opponent)}
                    <small>{g.points > g.allowed ? "Won" : g.points < g.allowed ? "Lost" : "Tied"} {g.points}–{g.allowed}</small>
                  </span>
                  <span className="whisker" aria-hidden="true">
                    <u style={g.gap > 0 ? { left: "50%", right: `${100 - along(g.gap, max)}%` } : { left: `${along(g.gap, max)}%`, right: "50%" }} />
                  </span>
                  <span className="rank-gap">{points(g.gap)}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
