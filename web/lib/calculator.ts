// Evaluates the model file in the browser. It must match `predict` in model/tell_meter/calculator.py: the examples in
// tests/fixtures come from there.
import { ordinal, pct } from "./report";

type Node = number | [feature: number, threshold: number, left: number, right: number];
type Target = "pass" | "shotgun";
type Formula = { intercept: number; league: number; leans: Record<string, number> };

export type Model = {
  season: number;
  sureness: Record<"before_formation" | "with_formation", { low: number; right: number }[]>;
  features: Record<Target, string[]>;
  trees: Record<Target, Node[][]>;
  formula: Record<Target, Formula>;
};

export type Leans = Record<string, number>;

/** The numbers the model reads, named as in the data. */
export type Spot = {
  down: number;
  ydstogo: number;
  yardline_100: number;
  qtr: number;
  half_seconds_remaining: number;
  game_seconds_remaining: number;
  score_differential: number;
};

/** What a person enters. `lead` is the offense's lead, negative when it trails. */
export type Entry = { down: number; toGo: number; yardsToGoal: number; quarter: number; minutes: number; lead: number };

export type Answer = { shotgun: number; under: number; gun: number; overall: number };

export function toSpot(e: Entry): Spot {
  const seconds = e.minutes * 60;
  const half = e.quarter === 1 || e.quarter === 3 ? seconds + 900 : seconds;
  return {
    down: e.down,
    ydstogo: e.toGo,
    yardline_100: e.yardsToGoal,
    qtr: e.quarter,
    half_seconds_remaining: half,
    game_seconds_remaining: e.quarter <= 2 ? half + 1800 : half,
    score_differential: e.lead,
  };
}

/** Keep an entry possible: no more yards to go than there is field, and no more clock than the period has. */
export function tidy(e: Entry): Entry {
  return { ...e, toGo: Math.min(e.toGo, e.yardsToGoal), minutes: Math.min(e.minutes, lastMinute(e.quarter)) };
}

export const lastMinute = (quarter: number) => (quarter === 5 ? 10 : 15);

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

function rawScore(trees: Node[][], x: number[]) {
  let total = 0;
  for (const nodes of trees) {
    let node = nodes[0];
    while (typeof node !== "number") node = nodes[x[node[0]] <= node[1] ? node[2] : node[3]];
    total += node;
  }
  return total;
}

export function predict(model: Model, spot: Spot, leans: Leans): { league: Answer; team: Answer } {
  const row: Record<string, number> = {
    ...spot,
    goal_to_go: spot.ydstogo >= spot.yardline_100 ? 1 : 0,
    score_per_minute: spot.score_differential / (spot.game_seconds_remaining / 60 + 1),
  };
  const when = spot.down <= 2 ? "early" : "late";

  const one = (target: Target, look: "shotgun" | "under") => {
    const x = model.features[target].map((f) => (f === "shotgun" ? (look === "shotgun" ? 1 : 0) : row[f]));
    const f = model.formula[target];
    const league = f.intercept + f.league * rawScore(model.trees[target], x);
    const cell: Record<string, string> = {
      pass: "pass",
      pass_look: `pass_look:${look}`,
      pass_look_down: `pass_look_down:${look}:${when}`,
      shotgun: "shotgun",
      shotgun_down: `shotgun_down:${when}`,
    };
    const shift = Object.entries(f.leans).reduce((sum, [name, w]) => sum + w * (leans[cell[name]] ?? 0), 0);
    return [sigmoid(league), sigmoid(league + shift)];
  };

  const shotgun = one("pass", "shotgun");
  const under = one("pass", "under");
  const gun = one("shotgun", "under");
  const at = (i: number): Answer => ({
    shotgun: shotgun[i],
    under: under[i],
    gun: gun[i],
    overall: gun[i] * shotgun[i] + (1 - gun[i]) * under[i],
  });
  return { league: at(0), team: at(1) };
}

/** The likelier call and its chance. */
export const favored = (pass: number) => (pass >= 0.5 ? { call: "Pass", chance: pass } : { call: "Run", chance: 1 - pass });

export function verdict(pass: number) {
  const { call, chance } = favored(pass);
  if (chance < 0.6) return "Close to a coin flip";
  if (chance < 0.75) return `Leans ${call.toLowerCase()}`;
  return chance < 0.9 ? `Probably a ${call.toLowerCase()}` : `Almost certainly a ${call.toLowerCase()}`;
}

/** How often predictions this clear were right on seasons the model had not seen. */
export function trackRecord(model: Model, pass: number) {
  const { chance } = favored(pass);
  return model.sureness.before_formation.findLast((b) => chance >= b.low)!.right;
}

export function why(name: string | null, league: number, team: number) {
  if (!name) return "This is how a typical team plays it. Pick an offense to add its habits.";
  const gap = Math.round(team * 100) - Math.round(league * 100);
  const start = `A typical team would pass ${pct(league)} of the time here.`;
  if (Math.abs(gap) < 2) return `${start} The ${name} play it about the same.`;
  return `${start} The ${name} have ${gap > 0 ? "passed more" : "run more"} than most in spots like this.`;
}

export function scoreText(lead: number) {
  if (lead === 0) return "Tied";
  return lead > 0 ? `Up ${lead}` : `Down ${-lead}`;
}

export const minutesText = (m: number) => (m === 0 ? "Under a minute left" : `${m} ${m === 1 ? "minute" : "minutes"} left`);

export function rankText(rank: number, of: number) {
  if (rank === 1) return "best";
  if (rank === of) return "worst";
  const n = rank <= of / 2 ? rank : of - rank + 1;
  const suffix = n >= 11 && n <= 13 ? "th" : n <= 4 ? ordinal(n).slice(-2) : "th";
  return `${n}${suffix} ${rank <= of / 2 ? "best" : "worst"}`;
}

/** Things the number doesn't cover in this spot. */
export function caveat(e: Entry) {
  if (e.down === 4) return "This assumes they go for it. It doesn't predict punts or kicks.";
  if (e.lead > 0 && e.quarter === 4 && e.minutes <= 2) return "They may just kneel to end the game. Kneel-downs aren't counted here.";
  return null;
}
