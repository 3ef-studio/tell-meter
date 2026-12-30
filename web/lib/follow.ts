// Follow a game: turn what happened on one play into the next situation, and keep a log of calls and sportsbook prices.
import { lastMinute, type Entry } from "./calculator";

/** Everything needed to put the calculator back where it was. `seconds` is the clock in the quarter. */
export type Moment = { entry: Entry; seconds: number; offense: string; defense: string };

export type Result = "run" | "complete" | "incomplete" | "scramble" | "sack" | "intercepted";
export const RESULTS: [Result, string][] = [
  ["run", "Run"], ["complete", "Pass caught"], ["incomplete", "Incomplete"],
  ["scramble", "QB scramble"], ["sack", "Sack"], ["intercepted", "Intercepted"],
];

/** The call, not the outcome, as in the model: sacks and scrambles were called as passes. */
export const wasPass = (r: Result) => r !== "run";
export const hasYards = (r: Result) => r !== "incomplete" && r !== "intercepted";

export type Prices = { pass: number | null; run: number | null; at: string | null };
export type Play = {
  at: string;
  result: Result;
  yards: number;
  /** What the calculator said before the play, with the formation unknown and for each formation. */
  said: { overall: number; shotgun: number; under: number };
  prices: Prices;
};
/** One step of the game. Steps without a play only moved the ball to the other team. */
export type Step = { before: Moment; play: Play | null };

// Typical seconds between snaps, 2022 to 2024 medians. In the last two minutes of a half teams hurry.
const RUNOFF = 38;
const RUNOFF_HURRY = 10;
const RUNOFF_INCOMPLETE = 5;
/** Yards to the end zone after a touchback on a kickoff: the most common start. */
export const AFTER_KICKOFF = 65;

const at = (m: Moment, seconds: number, change: Partial<Entry>): Moment => ({
  ...m, seconds, entry: { ...m.entry, minutes: Math.round(seconds / 60), ...change },
});

/** The other team gets the ball, first and ten, with the score seen from its side. */
export function turnOver(m: Moment, yardsToGoal = 100 - m.entry.yardsToGoal): Moment {
  const spot = Math.min(99, Math.max(1, yardsToGoal));
  return {
    ...m, offense: m.defense, defense: m.offense,
    entry: { ...m.entry, down: 1, toGo: Math.min(10, spot), yardsToGoal: spot, lead: 0 - m.entry.lead },
  };
}

const scored = (m: Moment, points: number) =>
  turnOver({ ...m, entry: { ...m.entry, lead: m.entry.lead + points } }, AFTER_KICKOFF);

export function fieldGoal(m: Moment): { next: Moment; note: string } {
  return { next: scored(m, 3), note: "Added 3 points and gave the other team the ball on its own 35." };
}

/** The situation after a play, and what a person should check. */
export function advance(m: Moment, result: Result, yards: number): { next: Moment; note: string | null } {
  const { down, toGo, yardsToGoal, quarter } = m.entry;
  const hurry = (quarter === 2 || quarter >= 4) && m.seconds <= 120;
  const used = result === "incomplete" || result === "intercepted" ? RUNOFF_INCOMPLETE : hurry ? RUNOFF_HURRY : RUNOFF;
  const later = at(m, Math.max(0, m.seconds - used), {});
  if (result === "intercepted") return { next: turnOver(later), note: "Other team's ball. Set where they took over." };

  const gain = hasYards(result) ? yards : 0;
  const left = yardsToGoal - gain;
  if (left <= 0) {
    return { next: scored(later, 7), note: "Touchdown. Added 7 points and gave the other team the ball on its own 35. Fix the score if the kick missed or they went for two." };
  }
  if (left >= 100) {
    // The team that scored the safety also gets the ball, after a free kick.
    return { next: scored(later, -2), note: "Safety. Gave the other team 2 points and the ball. Set where they took over." };
  }
  if (gain >= toGo) return { next: at(later, later.seconds, { down: 1, toGo: Math.min(10, left), yardsToGoal: left }), note: null };
  if (down === 4) return { next: turnOver(later, 100 - left), note: "Stopped on 4th down. Other team's ball." };
  return { next: at(later, later.seconds, { down: down + 1, toGo: toGo - gain, yardsToGoal: left }), note: null };
}

/** A new quarter starts with a full clock. */
export const fullClock = (quarter: number) => lastMinute(quarter) * 60;

// ---------------------------------------------------------------- prices

/** American odds from a sign and typed digits. Null when empty; undefined when it can't be a price. */
export function parsePrice(minus: boolean, digits: string): number | null | undefined {
  if (digits === "") return null;
  const n = Number(digits);
  if (!/^\d+$/.test(digits) || n < 100 || n > 100000) return undefined;
  return minus ? -n : n;
}

export const impliedChance = (price: number) => (price < 0 ? -price / (100 - price) : 100 / (100 + price));
export const priceText = (price: number) => (price < 0 ? `−${-price}` : `+${price}`);

/** The share of stakes a sportsbook keeps when both sides are bet evenly to their chances. */
export function sportsbookCut({ pass, run }: Pick<Prices, "pass" | "run">) {
  if (pass === null || run === null) return null;
  return 1 - 1 / (impliedChance(pass) + impliedChance(run));
}

// ---------------------------------------------------------------- the log

export function tally(steps: Step[]) {
  const plays = steps.flatMap((s) => s.play ?? []);
  const cuts = plays.flatMap((p) => sportsbookCut(p.prices) ?? []);
  return {
    plays: plays.length,
    right: plays.filter((p) => p.said.overall >= 0.5 === wasPass(p.result)).length,
    priced: cuts.length,
    cut: cuts.length ? cuts.reduce((a, b) => a + b, 0) / cuts.length : null,
  };
}

const COLUMNS = [
  "logged_at", "offense", "defense", "quarter", "minutes_left", "down", "to_go", "yards_to_goal", "offense_lead",
  "pass_chance", "pass_chance_shotgun", "pass_chance_under_center", "price_pass", "price_run", "priced_at", "result",
  "yards", "called_pass",
];

export function toCsv(steps: Step[]) {
  const rows = steps.flatMap(({ before: { entry: e, offense, defense }, play: p }) =>
    p ? [[
      p.at, offense, defense, e.quarter, e.minutes, e.down, e.toGo, e.yardsToGoal, e.lead, p.said.overall.toFixed(4),
      p.said.shotgun.toFixed(4), p.said.under.toFixed(4), p.prices.pass ?? "", p.prices.run ?? "", p.prices.at ?? "",
      p.result, hasYards(p.result) ? p.yards : "", wasPass(p.result) ? 1 : 0,
    ]] : []);
  return [COLUMNS, ...rows].map((r) => r.join(",")).join("\n") + "\n";
}

// ---------------------------------------------------------------- kept in this browser

const KEY = "tell-meter-game-1";
export type Saved = { now: Moment; steps: Step[] };

/** Storage can be full, blocked or hold something old. The calculator works without it. */
export function readSaved(): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    return s && Array.isArray(s.steps) && s.steps.length && s.now?.entry ? s : null;
  } catch {
    return null;
  }
}

export function writeSaved(s: Saved): boolean {
  try {
    if (s.steps.length) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}
