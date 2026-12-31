import { describe, expect, it } from "vitest";
import type { Entry } from "@/lib/calculator";
import { advance, fieldGoal, parsePrice, sportsbookCut, tally, toCsv, turnOver, wasPass, type Moment, type Play, type Step } from "@/lib/follow";

const moment = (e: Partial<Entry> = {}, seconds = 600): Moment => ({
  entry: { down: 1, toGo: 10, yardsToGoal: 60, quarter: 1, minutes: 10, lead: 0, ...e }, seconds, offense: "DET", defense: "CHI",
});
const after = (e: Partial<Entry>, ...play: [Parameters<typeof advance>[1], number]) => advance(moment(e), ...play).next;

describe("the next play", () => {
  it("counts downs and yards", () => {
    expect(after({}, "run", 4).entry).toMatchObject({ down: 2, toGo: 6, yardsToGoal: 56 });
    expect(after({ down: 2, toGo: 6 }, "sack", -7).entry).toMatchObject({ down: 3, toGo: 13, yardsToGoal: 67 });
    expect(after({ down: 3, toGo: 6 }, "incomplete", 0).entry).toMatchObject({ down: 4, toGo: 6, yardsToGoal: 60 });
    expect(after({ down: 3, toGo: 6 }, "scramble", 6).entry).toMatchObject({ down: 1, toGo: 10, yardsToGoal: 54 });
  });
  it("makes it goal to go near the end zone", () => {
    expect(after({ yardsToGoal: 18 }, "complete", 12).entry).toMatchObject({ down: 1, toGo: 6, yardsToGoal: 6 });
  });
  it("hands the ball over after a failed 4th down, at the new spot", () => {
    const next = after({ down: 4, toGo: 3, yardsToGoal: 40, lead: -4 }, "run", 1);
    expect(next).toMatchObject({ offense: "CHI", defense: "DET", entry: { down: 1, toGo: 10, yardsToGoal: 61, lead: 4 } });
  });
  it("scores touchdowns, safeties and field goals from the other side's view", () => {
    expect(after({ yardsToGoal: 8, lead: -3 }, "complete", 8)).toMatchObject({ offense: "CHI", entry: { lead: -4, yardsToGoal: 65, down: 1 } });
    expect(after({ yardsToGoal: 97, lead: 0 }, "sack", -3)).toMatchObject({ offense: "CHI", entry: { lead: 2 } });
    expect(fieldGoal(moment({ lead: 0 })).next).toMatchObject({ offense: "CHI", entry: { lead: -3 } });
  });
  it("keeps the ball in play and doesn't write a tie as minus zero", () => {
    expect(Object.is(turnOver(moment()).entry.lead, 0)).toBe(true);
    expect(turnOver(moment({ yardsToGoal: 97 })).entry).toMatchObject({ yardsToGoal: 3, toGo: 3 });
  });
  it("runs the clock, slower after an incompletion, and stops at zero", () => {
    expect(after({}, "run", 3).seconds).toBe(562);
    expect(after({}, "incomplete", 0).seconds).toBe(595);
    expect(advance(moment({}, 20), "run", 3).next).toMatchObject({ seconds: 0, entry: { minutes: 0 } });
  });
  it("counts sacks and scrambles as passes, like the model", () => {
    expect((["run", "scramble", "sack", "incomplete"] as const).map(wasPass)).toEqual([false, true, true, true]);
  });
});

describe("prices", () => {
  it("reads American odds", () => {
    expect([parsePrice(true, "140"), parsePrice(false, "115"), parsePrice(true, ""), parsePrice(true, "95")]).toEqual([-140, 115, null, undefined]);
  });
  it("works out the sportsbook's cut", () => {
    expect(sportsbookCut({ pass: -110, run: -110 })).toBeCloseTo(0.0455, 4);
    expect(sportsbookCut({ pass: -120, run: -120 })).toBeCloseTo(0.0833, 4);
    expect(sportsbookCut({ pass: -110, run: null })).toBeNull();
  });
});

it("logs plays, not changes of possession", () => {
  const play: Play = { at: "2026-12-29T00:00:00Z", result: "complete", yards: 7, said: { overall: 0.7, shotgun: 0.8, under: 0.4 }, prices: { pass: -110, run: -110, at: "2026-12-28T23:59:50Z" } };
  const steps: Step[] = [{ before: moment(), play }, { before: moment(), play: null }, { before: moment(), play: { ...play, result: "run", prices: { pass: null, run: null, at: null } } }];
  expect(tally(steps)).toMatchObject({ plays: 2, right: 1, priced: 1 });
  const [head, ...rows] = toCsv(steps).trim().split("\n");
  expect(rows).toHaveLength(2);
  expect(rows[0].split(",")).toHaveLength(head.split(",").length);
  expect(rows[0]).toContain("0.7000,0.8000,0.4000,-110,-110,2026-12-28T23:59:50Z,complete,7,1");
});
