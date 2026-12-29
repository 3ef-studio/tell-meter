import { describe, expect, it } from "vitest";
import { along, epaText, habitHeadline, habitRates, isClear, place, points, possessive, reach, roomForLabels, verdict, type TeamSeason } from "@/lib/season";

const team: TeamSeason = {
  season: 2026, team: "KC", rank: 31, games: 15, calls: 948, guessed: 0.707, expectedGuessed: 0.74, gap: -0.034,
  margin: 0.026, epa: 0.08,
};

it("shows shares as signed points", () => {
  expect([0.036, -0.034, 0, 0.0004].map(points)).toEqual(["+3.6", "−3.4", "0.0", "0.0"]);
  expect([0.131, -0.055].map(epaText)).toEqual(["+0.13", "−0.06"]);
});

it("counts a rank from the nearer end", () => {
  expect([1, 2, 3, 16, 17, 30, 31, 32].map((r) => place(r, 32).replace(" of 32 offenses", ""))).toEqual([
    "Easiest to read", "2nd easiest to read", "3rd easiest to read", "16th easiest to read", "16th hardest to read",
    "3rd hardest to read", "2nd hardest to read", "Hardest to read",
  ]);
  expect(place(11, 32)).toMatch(/^11th/);
});

it("only calls a gap real when it is outside the margin", () => {
  expect(isClear(team)).toBe(true);
  expect(verdict(team)).toMatch(/bigger than luck/);
  expect(verdict({ ...team, gap: -0.02 })).toMatch(/small enough to be luck/);
});

describe("plots", () => {
  it("centers zero and keeps everything inside", () => {
    expect(along(0, 0.05)).toBe(50);
    expect([along(0.05, 0.05), along(-0.05, 0.05), along(9, 0.05)]).toEqual([100, 0, 100]);
    expect(reach([0.031, -0.06], 0.02)).toBeCloseTo(0.08);
    expect(reach([])).toBeGreaterThan(0);
  });
  it("drops labels that would collide", () => {
    expect(roomForLabels([{ x: 10, y: 50 }, { x: 12, y: 50 }, { x: 60, y: 50 }], 680, 350)).toEqual([false, true, true]);
  });
});

it("words habits in the direction the team leaned", () => {
  const h = { rank: 1, situation: "1st down, shotgun", leansPass: false, passes: 94, calls: 188, expected: 0.66, gamesLeaned: 13, games: 15 };
  expect(habitHeadline(h)).toBe("Run on 50%");
  expect(habitRates(h).league).toBeCloseTo(0.34);
  expect(possessive("KC")).toBe("Chiefs’");
});
