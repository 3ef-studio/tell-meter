import type { Metadata } from "next";
import Link from "next/link";
import { EpaChart } from "@/components/EpaChart";
import { SeasonPicks } from "@/components/SeasonPicks";
import { rankedSeasons, ranking } from "@/lib/data";
import impact from "@/lib/impact.json";
import { along, isClear, points, reach } from "@/lib/season";
import { teamName } from "@/lib/teams";

export const metadata: Metadata = { title: "Season rankings" };

export default async function SeasonPage({ searchParams }: PageProps<"/season">) {
  const query = await searchParams;
  const seasons = await rankedSeasons();
  if (seasons.length === 0) {
    return <p className="empty">The rankings aren&apos;t loaded yet. Run <code>tell-meter load</code>, then reload this page.</p>;
  }
  const season = seasons.find((s) => String(s) === query.season) ?? seasons[0];
  const teams = await ranking(season);
  const max = reach(teams.map((t) => Math.abs(t.gap) + t.margin), 0.005);
  const clear = teams.filter(isClear).length;

  return (
    <>
      <h1>Easiest to read, hardest to read</h1>
      <p className="lede">
        How much more often the model guessed each offense&apos;s calls than it would for a team following league habits
        in the same spots, in percentage points.
      </p>
      <SeasonPicks seasons={seasons} current={season} path="/season" />
      <p className="note">
        The line through each dot is the range luck could cover. {clear} of {teams.length} teams (solid dots) are clearly
        off zero. Don&apos;t read much into the order of the rest.
      </p>
      <div className="rank-head" aria-hidden="true">
        <span className="rank-ends"><span>Harder</span><span>Easier</span></span>
      </div>
      <ol className="ranks">
        {teams.map((t) => (
          <li key={t.team}>
            <Link href={`/team/${t.team}?season=${season}`}>
              <span className="rank-n">{t.rank}</span>
              <span className="rank-team">{teamName(t.team)}</span>
              <span className="whisker" aria-hidden="true">
                <b style={{ left: `${along(t.gap - t.margin, max)}%`, right: `${100 - along(t.gap + t.margin, max)}%` }} />
                <i className={isClear(t) ? "clear" : ""} style={{ left: `${along(t.gap, max)}%` }} />
              </span>
              <span className="rank-gap">{points(t.gap)}</span>
            </Link>
          </li>
        ))}
      </ol>

      <section className="impact">
        <h2>Does being easy to read hurt?</h2>
        <p>
          Not in a way you can see over a season. Across {impact.team_seasons} team seasons since {impact.seasons[0]},
          the easiest offenses to read played about as well as the hardest (correlation{" "}
          {impact.gap_vs_epa.r.toFixed(2)}, where 0 means no link).
        </p>
        <EpaChart key={season} teams={teams} />
        <p>
          On single plays there is a small cost, mostly on runs. For the same down, distance and field position, a run
          the model saw coming 10 points more clearly gained about {Math.abs(impact.run_epa_per_10_points.change).toFixed(3)}{" "}
          fewer expected points. For passes it was about {Math.abs(impact.pass_epa_per_10_points.change).toFixed(3)}.
        </p>
        <p className="note">
          Expected points added (EPA) measures how much a play helped, given the situation. Good teams can afford to be
          predictable, so this shows a pattern, not a cause.
        </p>
      </section>
    </>
  );
}
