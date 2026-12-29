const NAMES: Record<string, string> = {
  ARI: "Cardinals", ATL: "Falcons", BAL: "Ravens", BUF: "Bills", CAR: "Panthers", CHI: "Bears", CIN: "Bengals",
  CLE: "Browns", DAL: "Cowboys", DEN: "Broncos", DET: "Lions", GB: "Packers", HOU: "Texans", IND: "Colts",
  JAX: "Jaguars", KC: "Chiefs", LA: "Rams", LAC: "Chargers", LV: "Raiders", MIA: "Dolphins", MIN: "Vikings",
  NE: "Patriots", NO: "Saints", NYG: "Giants", NYJ: "Jets", PHI: "Eagles", PIT: "Steelers", SEA: "Seahawks",
  SF: "49ers", TB: "Buccaneers", TEN: "Titans", WAS: "Commanders",
};

export const isTeam = (code: string) => Object.hasOwn(NAMES, code);

export const teamName = (code: string) => NAMES[code] ?? code;

export function weekName(season: number, week: number, phase: string) {
  if (phase !== "POST") return `Week ${week}`;
  // The regular season grew from 17 weeks to 18 in 2021.
  const round = week - (season >= 2021 ? 18 : 17);
  return ["Wild card", "Divisional round", "Conference championships", "Super Bowl"][round - 1] ?? `Week ${week}`;
}
