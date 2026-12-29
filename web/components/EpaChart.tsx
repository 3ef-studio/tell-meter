"use client";

import Link from "next/link";
import { useState } from "react";
import { along, epaText, points, reach, roomForLabels, type TeamSeason } from "@/lib/season";
import { teamName } from "@/lib/teams";

/** Each team's readability against how well its offense plays. Tap or tab to a dot to name it. */
export function EpaChart({ teams }: { teams: TeamSeason[] }) {
  const [picked, setPicked] = useState(teams[0].team);
  const x = reach(teams.map((t) => t.gap));
  const y = reach(teams.map((t) => t.epa), 0.05);
  const room = roomForLabels(teams.map((q) => ({ x: along(q.gap, x), y: along(q.epa, y) })), 680, 350);
  const t = teams.find((q) => q.team === picked) ?? teams[0];
  return (
    <figure className="scatter">
      <p className="axis-y">Better offense</p>
      <div className="plot">
        {teams.map((q, i) => (
          <button
            key={q.team} type="button" className={q.team === t.team ? "dot on" : "dot"} aria-pressed={q.team === t.team}
            style={{ left: `${along(q.gap, x)}%`, bottom: `${along(q.epa, y)}%` }}
            aria-label={`${teamName(q.team)}, ${points(q.gap)} points, ${epaText(q.epa)} EPA per call`}
            onClick={() => setPicked(q.team)} onMouseEnter={() => setPicked(q.team)} onFocus={() => setPicked(q.team)}
          >
            <i />
            {room[i] && <span>{q.team}</span>}
          </button>
        ))}
      </div>
      <p className="axis-y">Worse offense</p>
      <div className="ruler-ends"><span>Hard to read</span><span>Easy to read</span></div>
      <figcaption aria-live="polite">
        <Link href={`/team/${t.team}?season=${t.season}`}>{teamName(t.team)}</Link>: guessed {points(t.gap)} points
        against expected, {epaText(t.epa)} expected points per call
      </figcaption>
    </figure>
  );
}
