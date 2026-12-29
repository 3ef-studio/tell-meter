// Pure helpers that turn stored rows into what the report says. No database access here.

export type Play = {
  playId: number;
  drive: number;
  driveResult: string | null;
  quarter: number;
  clock: string;
  down: number;
  toGo: number;
  yardsToGoal: number;
  isPass: boolean;
  passChance: number;
  description: string;
};

export type Tell = {
  rank: number;
  situation: string;
  leansPass: boolean;
  passes: number;
  calls: number;
  expected: number;
  seasonPasses: number;
  seasonCalls: number;
  seasonExpected: number | null;
  habit: boolean;
  chance: number;
  playIds: number[];
};

export type Drive = { number: number; result: string; plays: Play[]; guessed: number; runningShare: number };

export const pct = (x: number) => `${Math.round(x * 100)}%`;

export const wasGuessed = (p: Pick<Play, "isPass" | "passChance">) => p.passChance >= 0.5 === p.isPass;

/** Group an offense's calls into drives, with the share guessed so far in the game after each one. */
export function drives(plays: Play[]): Drive[] {
  const out: Drive[] = [];
  let last: number | null = null;
  let seen = 0;
  let right = 0;
  for (const p of plays) {
    if (p.drive !== last) {
      out.push({ number: out.length + 1, result: p.driveResult ?? "Unknown", plays: [], guessed: 0, runningShare: 0 });
      last = p.drive;
    }
    const d = out[out.length - 1];
    d.plays.push(p);
    seen += 1;
    if (wasGuessed(p)) {
      d.guessed += 1;
      right += 1;
    }
    d.runningShare = right / seen;
  }
  return out;
}

export function meterSentence(predictability: number) {
  if (predictability >= 45 && predictability <= 55) return "About as easy to read as a typical offense";
  return predictability > 55
    ? `Easier to read than ${predictability}% of offenses`
    : `Harder to read than ${100 - predictability}% of offenses`;
}

/** Was it the situations, or the team's own choices? */
export function choiceSentence(guessed: number, expected: number) {
  const gap = Math.round(guessed * 100) - Math.round(expected * 100);
  const base = `A team following league habits in these spots would be guessed ${pct(expected)} of the time`;
  if (Math.abs(gap) < 4) return `${base}, so the situations explain most of it.`;
  return gap > 0 ? `${base}, so this team gave away more than it had to.` : `${base}, so this team hid its calls well.`;
}

export function tellHeadline(t: Tell) {
  const n = t.leansPass ? t.passes : t.calls - t.passes;
  return `${t.leansPass ? "Passed" : "Ran"} ${n === t.calls ? `all ${n}` : `${n} of ${t.calls}`}`;
}

/** Rates in the direction the team leaned, so every number in a tell reads the same way. */
export function tellRates(t: Tell) {
  const flip = (x: number) => (t.leansPass ? x : 1 - x);
  return {
    team: flip(t.passes / t.calls),
    league: flip(t.expected),
    season: t.seasonCalls ? flip(t.seasonPasses / t.seasonCalls) : null,
    seasonLeague: t.seasonExpected == null ? null : flip(t.seasonExpected),
  };
}

export type Trust = "habit" | "strong" | "luck";

export function trust(t: Tell): { level: Trust; label: string; detail: string } {
  const r = tellRates(t);
  const verb = t.leansPass ? "passed" : "ran";
  const earlier =
    r.season == null || r.seasonLeague == null
      ? "No earlier games this season to compare with."
      : `Earlier this season they ${verb} on ${pct(r.season)} of ${t.seasonCalls} calls like this. The league would on ${pct(r.seasonLeague)}.`;
  if (t.habit) return { level: "habit", label: "Season habit", detail: earlier };
  const luck = t.chance < 0.01 ? "under 1%" : `about ${pct(t.chance)}`;
  return t.chance <= 0.1
    ? { level: "strong", label: "New this game", detail: `Luck alone shows something this strong in ${luck} of games. ${earlier}` }
    : { level: "luck", label: "Could be luck", detail: `Luck alone shows something this strong in ${luck} of games. ${earlier}` };
}

export const ordinal = (n: number) => ["", "1st", "2nd", "3rd", "4th"][n] ?? `${n}th`;

export function spot(yardsToGoal: number) {
  if (yardsToGoal === 50) return "midfield";
  return yardsToGoal > 50 ? `own ${100 - yardsToGoal}` : `opponent ${yardsToGoal}`;
}

export const quarterName = (q: number) => (q <= 4 ? `Q${q}` : "OT");
