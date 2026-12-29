"use client";

import { useState } from "react";
import { TeamSheet } from "./TeamSheet";
import type { Play, Tell } from "@/lib/report";

type Sheet = {
  team: string; season: number; name: string; calls: number; guessed: number; expectedGuessed: number; predictability: number;
  plays: Play[]; tells: Tell[];
};

/** Both offenses side by side on a wide screen, one at a time on a phone. */
export function GameSheets({ sheets }: { sheets: Sheet[] }) {
  const [shown, setShown] = useState(0);
  return (
    <>
      <div className="switch" role="group" aria-label="Choose an offense">
        {sheets.map((s, i) => (
          <button key={s.team} type="button" aria-pressed={i === shown} onClick={() => setShown(i)}>
            {s.name} offense
          </button>
        ))}
      </div>
      <div className="sheets">
        {sheets.map((s, i) => (
          <div key={s.team} className={i === shown ? "side shown" : "side"}>
            <p className="side-name">{s.name} offense</p>
            <TeamSheet {...s} />
          </div>
        ))}
      </div>
    </>
  );
}
