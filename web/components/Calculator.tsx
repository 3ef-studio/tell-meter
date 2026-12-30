"use client";

import { useState } from "react";
import modelFile from "@/lib/calculator.json";
import {
  caveat, favored, lastMinute, minutesText, predict, rankText, scoreText, tidy, toSpot, trackRecord, verdict, why,
  type Entry, type Leans, type Model,
} from "@/lib/calculator";
import { ordinal, pct, spot as spotText } from "@/lib/report";
import { possessive } from "@/lib/season";

const model = modelFile as unknown as Model;

export type CalculatorTeam = {
  team: string;
  name: string;
  season: number;
  games: number;
  leans: Leans;
  runDefense: number;
  passDefense: number;
};

const START: Entry = { down: 1, toGo: 10, yardsToGoal: 75, quarter: 1, minutes: 15, lead: 0 };

function Dial({ label, text, value, min, max, onChange }: {
  label: string; text: string; value: number; min: number; max: number; onChange: (v: number) => void;
}) {
  return (
    <div className="dial">
      <label>
        <span className="dial-label">{label}</span>
        <span className="dial-text">{text}</span>
        <input
          type="range" min={min} max={max} value={value} aria-valuetext={text}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </label>
      <button type="button" aria-label={`${label}: one less`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <button type="button" aria-label={`${label}: one more`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

function Choice({ label, options, value, onChange }: {
  label: string; options: [number, string][]; value: number; onChange: (v: number) => void;
}) {
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div>
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </fieldset>
  );
}

function Split({ pass }: { pass: number }) {
  return (
    <div className="split" aria-hidden="true">
      <i className="pass" style={{ width: pct(pass) }} />
      <i className="run" />
    </div>
  );
}

export function Calculator({ teams, start }: { teams: CalculatorTeam[]; start: string | null }) {
  const [entry, setEntry] = useState(START);
  const [offense, setOffense] = useState(start ?? "");
  const [defense, setDefense] = useState("");
  const set = (change: Partial<Entry>) => setEntry((e) => tidy({ ...e, ...change }));

  const off = teams.find((t) => t.team === offense);
  const def = teams.find((t) => t.team === defense);
  const { league, team } = predict(model, toSpot(entry), off?.leans ?? {});
  const best = favored(team.overall);
  const note = caveat(entry);

  return (
    <div className="calc">
      <section className="answer" aria-label="Prediction">
        <div aria-live="polite">
          <p className="answer-head"><b>{best.call} {pct(best.chance)}</b> <span>{verdict(team.overall)}</span></p>
          <Split pass={team.overall} />
        </div>
        <dl className="looks">
          {([["Shotgun", team.shotgun, team.gun], ["Under center", team.under, 1 - team.gun]] as const).map(([look, p, chance]) => (
            <div key={look}>
              <dt>{look} <span>{pct(chance)} likely</span></dt>
              <dd>{favored(p).call} {pct(favored(p).chance)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <form className="inputs" onSubmit={(e) => e.preventDefault()}>
        {teams.length > 0 && (
          <div className="team-picks">
            <label>
              Offense
              <select value={offense} onChange={(e) => setOffense(e.target.value)}>
                <option value="">Typical team</option>
                {teams.map((t) => <option key={t.team} value={t.team}>{t.name}</option>)}
              </select>
            </label>
            <label>
              Defense
              <select value={defense} onChange={(e) => setDefense(e.target.value)}>
                <option value="">Any</option>
                {teams.filter((t) => t.team !== offense).map((t) => <option key={t.team} value={t.team}>{t.name}</option>)}
              </select>
            </label>
          </div>
        )}
        <Choice label="Down" value={entry.down} onChange={(down) => set({ down })} options={[1, 2, 3, 4].map((d) => [d, ordinal(d)])} />
        <Dial
          label="To go" value={entry.toGo} min={1} max={Math.min(25, entry.yardsToGoal)} onChange={(toGo) => set({ toGo })}
          text={entry.toGo >= entry.yardsToGoal ? `Goal, ${entry.toGo}` : `${entry.toGo}`}
        />
        {/* The slider runs the way the offense moves: right is closer to the end zone. */}
        <Dial
          label="Ball on" value={100 - entry.yardsToGoal} min={1} max={99} text={spotText(entry.yardsToGoal)}
          onChange={(v) => set({ yardsToGoal: 100 - v })}
        />
        <Dial label="Score" value={entry.lead} min={-35} max={35} text={scoreText(entry.lead)} onChange={(lead) => set({ lead })} />
        <Choice
          label="Quarter" value={entry.quarter} onChange={(quarter) => set({ quarter })}
          options={[[1, "1st"], [2, "2nd"], [3, "3rd"], [4, "4th"], [5, "OT"]]}
        />
        <Dial
          label="Clock" value={entry.minutes} min={0} max={lastMinute(entry.quarter)} text={minutesText(entry.minutes)}
          onChange={(minutes) => set({ minutes })}
        />
      </form>

      <section className="reasons">
        {note && <p className="filter">{note}</p>}
        <p>{why(off?.name ?? null, league.overall, team.overall)}</p>
        {def && (
          <p>
            By expected points allowed per call, the {def.name} have the {rankText(def.runDefense, teams.length)} run
            defense and the {rankText(def.passDefense, teams.length)} pass defense. That isn&apos;t in the prediction:
            in testing, it hardly changed what teams called.
          </p>
        )}
        <p className="note">
          When it was this sure on seasons it had never seen, it was right {pct(trackRecord(model, team.overall))} of the
          time.{" "}
          {off
            ? `The ${possessive(off.team)} habits come from ${off.games} games in ${off.season}. It doesn't know about injuries or new players.`
            : ""}
        </p>
      </section>
    </div>
  );
}
