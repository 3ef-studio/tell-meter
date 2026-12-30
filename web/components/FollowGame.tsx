"use client";

import { useState } from "react";
import { favored } from "@/lib/calculator";
import {
  hasYards, parsePrice, priceText, RESULTS, sportsbookCut, tally, toCsv, wasPass, type Prices, type Result, type Step,
} from "@/lib/follow";
import { ordinal, pct, quarterName, spot } from "@/lib/report";
import { Dial } from "./Dial";

type Typed = { minus: boolean; digits: string };
const BLANK: Typed = { minus: true, digits: "" };

function PriceField({ label, value, onChange }: { label: string; value: Typed; onChange: (v: Typed) => void }) {
  // Phone number pads have no minus key, so the sign is its own button.
  return (
    <div className="price">
      <span>{label}</span>
      <button
        type="button" aria-label={`${label} price: ${value.minus ? "minus" : "plus"}. Tap to switch.`}
        onClick={() => onChange({ ...value, minus: !value.minus })}
      >{value.minus ? "−" : "+"}</button>
      <input
        aria-label={`${label} price`} inputMode="numeric" autoComplete="off" maxLength={6} placeholder="110" value={value.digits}
        onChange={(e) => onChange({ ...value, digits: e.target.value.replace(/\D/g, "") })}
      />
    </div>
  );
}

export function FollowGame({ yardsToGoal, steps, note, unsaved, onPlay, onFieldGoal, onTurnOver, onUndo, onClear }: {
  yardsToGoal: number;
  steps: Step[];
  note: string | null;
  unsaved: boolean;
  onPlay: (result: Result, yards: number, prices: Prices) => void;
  onFieldGoal: () => void;
  onTurnOver: () => void;
  onUndo: () => void;
  onClear: () => void;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [yards, setYards] = useState(0);
  const [pass, setPass] = useState(BLANK);
  const [run, setRun] = useState(BLANK);
  const [pricedAt, setPricedAt] = useState<string | null>(null);
  const [sure, setSure] = useState(false);

  const prices = { pass: parsePrice(pass.minus, pass.digits), run: parsePrice(run.minus, run.digits) };
  const badPrice = prices.pass === undefined || prices.run === undefined;
  const cut = badPrice ? null : sportsbookCut({ pass: prices.pass!, run: prices.run! });
  const least = -Math.min(20, 100 - yardsToGoal);
  const gain = Math.max(least, Math.min(yards, yardsToGoal));
  const total = tally(steps);

  const reset = () => {
    setResult(null);
    setYards(0);
    setPass(BLANK);
    setRun(BLANK);
    setPricedAt(null);
    setSure(false);
  };
  const priced = (change: (v: Typed) => void) => (v: Typed) => {
    change(v);
    setPricedAt(new Date().toISOString());
  };
  const save = () => {
    if (!result || badPrice) return;
    const none = prices.pass === null && prices.run === null;
    onPlay(result, hasYards(result) ? gain : 0, { pass: prices.pass!, run: prices.run!, at: none ? null : pricedAt });
    reset();
  };
  const move = (go: () => void) => () => {
    go();
    reset();
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(steps)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `tell-meter-game-${new Date().toLocaleDateString("en-CA")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="follow" aria-labelledby="follow-title">
      <h2 id="follow-title">Follow the game</h2>
      <p aria-live="polite">{note ?? (steps.length ? "Ready for the next play." : "Say what happened, and this sets up the next play.")}</p>

      <details className="prices">
        <summary>Sportsbook prices <span>optional, before the snap</span></summary>
        <div>
          <PriceField label="Pass" value={pass} onChange={priced(setPass)} />
          <PriceField label="Run" value={run} onChange={priced(setRun)} />
        </div>
        {badPrice && <p>Prices are 100 or more, like −140 or +115.</p>}
        {cut !== null && <p>{cut >= 0 ? `The sportsbook keeps about ${(cut * 100).toFixed(1)}% at these prices.` : "Check these: together they would lose the sportsbook money."}</p>}
      </details>

      <fieldset className="choice results">
        <legend>What happened?</legend>
        <div>
          {RESULTS.map(([r, text]) => (
            <button key={r} type="button" aria-pressed={r === result} onClick={() => setResult(r)}>{text}</button>
          ))}
        </div>
      </fieldset>
      {result && hasYards(result) && (
        <Dial
          label="Yards gained" value={gain} min={least} max={yardsToGoal} onChange={setYards}
          text={gain === yardsToGoal ? "Touchdown" : gain < 0 ? `Lost ${-gain}` : `${gain}`}
        />
      )}
      <button type="button" className="save" disabled={!result || badPrice} onClick={save}>Save play</button>

      <div className="moves">
        <button type="button" onClick={move(onFieldGoal)}>Field goal good</button>
        <button type="button" onClick={move(onTurnOver)}>Other team&apos;s ball</button>
        <button type="button" disabled={!steps.length} onClick={move(onUndo)}>Undo</button>
      </div>
      <p className="note">
        After a punt, fumble or missed kick, tap Other team&apos;s ball, then set where it is. After a penalty, set the
        down and distance. The clock is an estimate, so correct it when it drifts.
      </p>

      {steps.length > 0 && (
        <div className="log">
          <h3>
            {total.plays === 0 ? "No plays saved yet" : `Called ${total.right} of ${total.plays} right`}
          </h3>
          {total.cut !== null && (
            <p>The sportsbook kept about {(total.cut * 100).toFixed(1)}% on average, over {total.priced} priced {total.priced === 1 ? "play" : "plays"}.</p>
          )}
          <ol>
            {steps.filter((s) => s.play).slice(-6).reverse().map(({ before, play }) => {
              const p = play!, e = before.entry, best = favored(p.said.overall);
              const right = p.said.overall >= 0.5 === wasPass(p.result);
              return (
                <li key={p.at}>
                  <span>
                    {before.offense && `${before.offense} `}{quarterName(e.quarter)}, {ordinal(e.down)} & {e.toGo}, {spot(e.yardsToGoal)}
                  </span>
                  <b>{RESULTS.find(([r]) => r === p.result)![1]}{hasYards(p.result) ? `, ${p.yards < 0 ? `lost ${-p.yards}` : p.yards}` : ""}</b>
                  <span>
                    Said {best.call.toLowerCase()} {pct(best.chance)}: {right ? "right" : "wrong"}
                    {(p.prices.pass !== null || p.prices.run !== null) &&
                      `. Prices: ${[p.prices.pass !== null && `pass ${priceText(p.prices.pass)}`, p.prices.run !== null && `run ${priceText(p.prices.run)}`].filter(Boolean).join(", ")}`}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="note">
            {unsaved
              ? "This browser won't keep the log, so download it before you leave the page."
              : "The log stays in this browser only. Download it to keep it."}
          </p>
          <div className="moves">
            <button type="button" disabled={!total.plays} onClick={download}>Download</button>
            {sure ? (
              <button type="button" onClick={move(onClear)}>Delete this log?</button>
            ) : (
              <button type="button" onClick={() => setSure(true)}>New game</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
