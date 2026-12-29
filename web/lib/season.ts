// Pure helpers for the season and team pages. No database access here.
import { pct } from "./report";
import { teamName } from "./teams";

export type TeamSeason = {
  season: number;
  team: string;
  rank: number;
  games: number;
  calls: number;
  guessed: number;
  expectedGuessed: number;
  gap: number;
  margin: number;
  epa: number;
};

export type Habit = {
  rank: number;
  situation: string;
  leansPass: boolean;
  passes: number;
  calls: number;
  expected: number;
  gamesLeaned: number;
  games: number;
};

/** A share as signed percentage points: 0.036 becomes "+3.6". */
export function points(x: number) {
  const v = Math.round(x * 1000) / 10;
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}`;
}

export const epaText = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(2)}`;

export const isClear = (t: Pick<TeamSeason, "gap" | "margin">) => Math.abs(t.gap) > t.margin;

/** Half-width of a plot centered on zero that fits every value, in whole points. */
export const reach = (values: number[], step = 0.02) =>
  Math.max(step, Math.ceil((Math.max(0, ...values.map(Math.abs)) + 1e-9) / step) * step);

/** Position on a plot running from -max to +max, as a percentage. */
export const along = (x: number, max: number) => 50 + (Math.max(-max, Math.min(max, x)) / max) * 50;

export function place(rank: number, of: number) {
  const nth = (n: number) => {
    const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
    return n === 1 ? "" : `${n}${s} `;
  };
  const easy = rank <= of / 2;
  const text = `${nth(easy ? rank : of - rank + 1)}${easy ? "easiest" : "hardest"} to read of ${of} offenses`;
  return text[0].toUpperCase() + text.slice(1);
}

export function verdict(t: TeamSeason) {
  const gave = `The model guessed ${pct(t.guessed)} of ${t.calls.toLocaleString("en-US")} calls. A team following league habits in the same spots would be guessed ${pct(t.expectedGuessed)} of the time.`;
  if (!isClear(t)) return `${gave} That gap is small enough to be luck.`;
  return `${gave} That gap is bigger than luck would explain.`;
}

export function habitHeadline(h: Habit) {
  const share = h.leansPass ? h.passes / h.calls : 1 - h.passes / h.calls;
  return `${h.leansPass ? "Pass" : "Run"} on ${pct(share)}`;
}

export function habitRates(h: Habit) {
  const flip = (x: number) => (h.leansPass ? x : 1 - x);
  return { team: flip(h.passes / h.calls), league: flip(h.expected) };
}

export const possessive = (code: string) => {
  const n = teamName(code);
  return n.endsWith("s") ? `${n}’` : `${n}’s`;
};

/** Which dots have room for a label to their right, on a plot of the given size in pixels. */
export function roomForLabels(dots: { x: number; y: number }[], width: number, height: number): boolean[] {
  const at = dots.map((d) => ({ x: (d.x / 100) * width, y: (d.y / 100) * height }));
  const taken: { x: number; y: number }[] = [];
  return at.map((d, i) => {
    const hitsDot = at.some((o, j) => j !== i && o.x > d.x - 4 && o.x < d.x + 46 && Math.abs(o.y - d.y) < 14);
    const hitsLabel = taken.some((o) => Math.abs(o.x - d.x) < 36 && Math.abs(o.y - d.y) < 14);
    if (hitsDot || hitsLabel || d.x + 40 > width) return false;
    taken.push(d);
    return true;
  });
}
