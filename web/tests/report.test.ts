import { describe, expect, it } from "vitest";
import { choiceSentence, drives, meterSentence, spot, tellHeadline, tellRates, trust, wasGuessed, type Play, type Tell } from "@/lib/report";

const play = (p: Partial<Play>): Play => ({
  playId: 1, drive: 1, driveResult: "Punt", quarter: 1, clock: "15:00", down: 1, toGo: 10, yardsToGoal: 75, isPass: true,
  passChance: 0.6, description: "", ...p,
});
const tell = (t: Partial<Tell>): Tell => ({
  rank: 1, situation: "Under center", leansPass: false, passes: 1, calls: 14, expected: 0.29, seasonPasses: 100,
  seasonCalls: 339, seasonExpected: 0.31, habit: false, chance: 0.24, playIds: [], ...t,
});

describe("drives", () => {
  it("groups calls and keeps a running share across the game", () => {
    const d = drives([
      play({ drive: 1 }), play({ drive: 1, isPass: false }), play({ drive: 3 }), play({ drive: 3, passChance: 0.2, isPass: false }),
    ]);
    expect(d.map((x) => [x.number, x.guessed, x.plays.length])).toEqual([[1, 1, 2], [2, 2, 2]]);
    expect(d.map((x) => x.runningShare)).toEqual([0.5, 0.75]);
  });
  it("handles an offense with no calls", () => expect(drives([])).toEqual([]));
});

it("counts a call as guessed only when the favored call was made", () => {
  expect(wasGuessed({ passChance: 0.7, isPass: true })).toBe(true);
  expect(wasGuessed({ passChance: 0.7, isPass: false })).toBe(false);
  expect(wasGuessed({ passChance: 0.3, isPass: false })).toBe(true);
});

it("describes the meter in the right direction", () => {
  expect(meterSentence(92)).toBe("Easier to read than 92% of offenses");
  expect(meterSentence(10)).toBe("Harder to read than 90% of offenses");
  expect(meterSentence(50)).toMatch(/typical/);
});

it("separates the situations from the team's choices", () => {
  expect(choiceSentence(0.86, 0.72)).toMatch(/gave away more/);
  expect(choiceSentence(0.6, 0.72)).toMatch(/hid its calls/);
  expect(choiceSentence(0.73, 0.72)).toMatch(/situations explain/);
});

describe("tells", () => {
  it("states run tells as run rates throughout", () => {
    const t = tell({});
    expect(tellHeadline(t)).toBe("Ran 13 of 14");
    expect(tellRates(t).league).toBeCloseTo(0.71);
    expect(tellRates(t).season).toBeCloseTo(239 / 339);
  });
  it("says all when every call went one way", () => expect(tellHeadline(tell({ passes: 0, calls: 9 }))).toBe("Ran all 9"));
  it("only claims what the evidence supports", () => {
    expect(trust(tell({ habit: true })).label).toBe("Season habit");
    expect(trust(tell({ chance: 0.05 })).label).toBe("New this game");
    expect(trust(tell({ chance: 0.24 })).label).toBe("Could be luck");
    expect(trust(tell({ seasonCalls: 0, seasonPasses: 0, seasonExpected: null })).detail).toMatch(/No earlier games/);
  });
});

it("names the spot on the field", () => {
  expect([75, 50, 12].map(spot)).toEqual(["own 25", "midfield", "opponent 12"]);
});
