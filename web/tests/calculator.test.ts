import { describe, expect, it } from "vitest";
import modelFile from "@/lib/calculator.json";
import { caveat, predict, rankText, scoreText, tidy, toSpot, trackRecord, verdict, why, type Answer, type Entry, type Leans, type Model, type Spot } from "@/lib/calculator";
import examples from "./fixtures/calculator-examples.json";

const model = modelFile as unknown as Model;
const entry: Entry = { down: 1, toGo: 10, yardsToGoal: 60, quarter: 4, minutes: 5, lead: 0 };

it("gives the same answers as the Python code on real situations", () => {
  const rows = examples as unknown as { spot: Spot; leans: Leans; answer: { league: Answer; team: Answer } }[];
  expect(rows.length).toBeGreaterThan(90);
  for (const row of rows) {
    const got = predict(model, row.spot, row.leans);
    for (const who of ["league", "team"] as const)
      for (const k of ["shotgun", "under", "gun", "overall"] as const) expect(got[who][k]).toBeCloseTo(row.answer[who][k], 10);
  }
});

describe("what a person enters", () => {
  it("turns quarter and minutes into the clock the model knows", () => {
    const clock = (quarter: number, minutes: number) => {
      const s = toSpot({ ...entry, quarter, minutes });
      return [s.half_seconds_remaining, s.game_seconds_remaining];
    };
    expect(clock(1, 15)).toEqual([1800, 3600]);
    expect(clock(2, 2)).toEqual([120, 1920]);
    expect(clock(3, 0)).toEqual([900, 900]);
    expect(clock(4, 5)).toEqual([300, 300]);
    expect(clock(5, 10)).toEqual([600, 600]);
  });
  it("keeps the entry possible", () => {
    expect(tidy({ ...entry, yardsToGoal: 4 }).toGo).toBe(4);
    expect(tidy({ ...entry, quarter: 5, minutes: 15 }).minutes).toBe(10);
  });
});

it("expects runs with a late lead and passes when behind", () => {
  const p = (lead: number) => predict(model, toSpot({ ...entry, lead }), {}).league.overall;
  expect(p(10)).toBeLessThan(0.2);
  expect(p(-10)).toBeGreaterThan(0.7);
});

it("moves toward a team's habit only in the formation it covers", () => {
  const spot = toSpot({ ...entry, quarter: 2 });
  const { league, team } = predict(model, spot, { "pass_look:shotgun": 0.1 });
  expect(team.shotgun).toBeGreaterThan(league.shotgun);
  expect(team.under).toBe(league.under);
});

it("claims no more than the odds support", () => {
  expect([0.55, 0.41, 0.7, 0.2, 0.95].map(verdict)).toEqual([
    "Close to a coin flip", "Close to a coin flip", "Leans pass", "Probably a run", "Almost certainly a pass",
  ]);
  expect(trackRecord(model, 0.5)).toBeLessThan(0.6);
  expect(trackRecord(model, 0.03)).toBeGreaterThan(0.9);
});

it("explains itself", () => {
  expect(why(null, 0.5, 0.5)).toMatch(/typical team/);
  expect(why("Lions", 0.62, 0.74)).toMatch(/passed more/);
  expect(why("Lions", 0.62, 0.63)).toMatch(/about the same/);
  expect([0, 7, -3].map(scoreText)).toEqual(["Tied", "Up 7", "Down 3"]);
  expect([1, 2, 16, 17, 21, 31, 32].map((r) => rankText(r, 32))).toEqual(["best", "2nd best", "16th best", "16th worst", "12th worst", "2nd worst", "worst"]);
  expect(caveat({ ...entry, down: 4 })).toMatch(/go for it/);
  expect(caveat({ ...entry, lead: 3, minutes: 1 })).toMatch(/kneel/);
  expect(caveat(entry)).toBeNull();
});
