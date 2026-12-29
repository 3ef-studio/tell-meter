"use client";

import Link from "next/link";
import { useState } from "react";
import {
  choiceSentence, drives, meterSentence, ordinal, pct, quarterName, spot, tellHeadline, tellRates, trust, wasGuessed,
  type Play, type Tell,
} from "@/lib/report";

type Props = {
  name: string;
  team: string;
  season: number;
  calls: number;
  guessed: number;
  expectedGuessed: number;
  predictability: number;
  plays: Play[];
  tells: Tell[];
};

export function TeamSheet({ name, team, season, calls, guessed, expectedGuessed, predictability, plays, tells }: Props) {
  const [tellRank, setTellRank] = useState<number | null>(null);
  const [playId, setPlayId] = useState<number | null>(null);
  const tell = tells.find((t) => t.rank === tellRank);
  const marked = tell ? new Set(tell.playIds) : null;
  const rows = drives(plays);

  return (
    <article className="sheet" aria-label={`${name} offense`}>
      <section className="meter">
        <h2>{meterSentence(predictability)}</h2>
        <div className="ruler" role="img" aria-label={`Predictability ${predictability} out of 100`}>
          <span className="ruler-mark" style={{ left: `${predictability}%` }}>{predictability}</span>
        </div>
        <div className="ruler-ends"><span>Hard to read</span><span>Easy to read</span></div>
        <p>
          The model guessed {pct(guessed)} of {calls} calls before the snap.{" "}
          {choiceSentence(guessed, expectedGuessed)}
        </p>
        <p className="more"><Link href={`/team/${team}?season=${season}`}>{name} in the {season} season</Link></p>
      </section>

      <section>
        <h3>Tells</h3>
        {tells.length === 0 ? (
          <p>No situation stood out from what luck would produce.</p>
        ) : (
          <ul className="tells">
            {tells.map((t) => {
              const r = tellRates(t);
              const why = trust(t);
              const on = t.rank === tellRank;
              return (
                <li key={t.rank} className={on ? "tell on" : "tell"}>
                  <div className="tell-top">
                    <span className="tell-situation">{t.situation}</span>
                    <span className={`trust ${why.level}`}>{why.label}</span>
                  </div>
                  <p className="tell-head">
                    {tellHeadline(t)}
                    <span> The league would {t.leansPass ? "pass" : "run"} on {pct(r.league)}.</span>
                  </p>
                  <div className={`bar ${t.leansPass ? "pass" : "run"}`} aria-hidden="true">
                    <i style={{ width: pct(r.team) }} />
                    <b style={{ left: pct(r.league) }} />
                  </div>
                  <p className="tell-why">{why.detail}</p>
                  <button type="button" aria-pressed={on} onClick={() => setTellRank(on ? null : t.rank)}>
                    {on ? "Show all calls" : `Show these ${t.calls} calls below`}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h3>Every call, drive by drive</h3>
        <ul className="key">
          <li><span className="cell pass">P</span> pass</li>
          <li><span className="cell run">R</span> run</li>
          <li><span className="cell fooled pass">P</span> fooled the model</li>
        </ul>
        {tell && <p className="filter" role="status">Showing {tell.situation.toLowerCase()} ({tell.calls} calls)</p>}
        <ol className="drives">
          {rows.map((d) => {
            const open = d.plays.find((p) => p.playId === playId);
            return (
              <li key={d.number}>
                <div className="drive-info">
                  <span>{d.number}. {d.result}</span>
                  <span className="drive-count">
                    {d.guessed} of {d.plays.length} guessed, {pct(d.runningShare)} so far
                  </span>
                </div>
                <div className="cells">
                  {d.plays.map((p) => {
                    const cls = ["cell", p.isPass ? "pass" : "run"];
                    if (!wasGuessed(p)) cls.push("fooled");
                    if (marked && !marked.has(p.playId)) cls.push("dim");
                    return (
                      <button
                        key={p.playId} type="button" className={cls.join(" ")} aria-expanded={p.playId === playId}
                        aria-label={`${ordinal(p.down)} and ${p.toGo}, ${p.isPass ? "pass" : "run"}, ${wasGuessed(p) ? "guessed" : "fooled the model"}`}
                        onClick={() => setPlayId(p.playId === playId ? null : p.playId)}
                      >
                        {p.isPass ? "P" : "R"}
                      </button>
                    );
                  })}
                </div>
                {open && (
                  <div className="play" role="status">
                    <strong>
                      {ordinal(open.down)} and {open.toGo}, {spot(open.yardsToGoal)}, {quarterName(open.quarter)} {open.clock}
                    </strong>
                    <span>Chance of a pass before the snap: {pct(open.passChance)}</span>
                    <span>{open.description}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </article>
  );
}
