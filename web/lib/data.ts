import "server-only";
import { Pool } from "pg";
import { databaseUrl, isUnloaded } from "./connection";
import type { Play, Tell } from "./report";
import type { Habit, TeamSeason } from "./season";

const globals = globalThis as unknown as { pool?: Pool };

function db() {
  return (globals.pool ??= new Pool({ connectionString: databaseUrl(process.env.DATABASE_URL), max: 5 }));
}

export type GameRow = {
  id: string;
  season: number;
  week: number;
  phase: string;
  date: string;
  away: string;
  home: string;
  awayScore: number;
  homeScore: number;
};

const GAME = `id, season, week, phase, to_char(date, 'YYYY-MM-DD') AS date, away, home,
  away_score AS "awayScore", home_score AS "homeScore"`;

export type WeekRow = { season: number; week: number; phase: string };

export async function weeks(): Promise<WeekRow[]> {
  try {
    const r = await db().query("SELECT DISTINCT season, week, phase FROM game ORDER BY season DESC, week");
    return r.rows;
  } catch (e) {
    if (isUnloaded(e)) return [];
    throw e;
  }
}

export type ListedGame = GameRow & { awayScorePct: number | null; homeScorePct: number | null };

export async function gamesInWeek(season: number, week: number): Promise<ListedGame[]> {
  const r = await db().query(
    `SELECT ${GAME},
       (SELECT predictability FROM team_game t WHERE t.game_id = g.id AND t.team = g.away) AS "awayScorePct",
       (SELECT predictability FROM team_game t WHERE t.game_id = g.id AND t.team = g.home) AS "homeScorePct"
     FROM game g WHERE season = $1 AND week = $2 ORDER BY date, id`,
    [season, week],
  );
  return r.rows;
}

export type TeamReport = {
  team: string;
  calls: number;
  guessed: number;
  expectedGuessed: number;
  predictability: number;
  plays: Play[];
  tells: Tell[];
};

export async function gameReport(id: string): Promise<{ game: GameRow; teams: TeamReport[] } | null> {
  const game = (await db().query(`SELECT ${GAME} FROM game WHERE id = $1`, [id])).rows[0] as GameRow | undefined;
  if (!game) return null;
  const [teams, plays, tells] = await Promise.all([
    db().query(
      `SELECT team, calls, guessed, expected_guessed AS "expectedGuessed", predictability
       FROM team_game WHERE game_id = $1`,
      [id],
    ),
    db().query(
      `SELECT offense, play_id AS "playId", drive, drive_result AS "driveResult", quarter, clock, down, to_go AS "toGo",
         yards_to_goal AS "yardsToGoal", is_pass AS "isPass", pass_chance AS "passChance", description
       FROM play WHERE game_id = $1 ORDER BY play_id`,
      [id],
    ),
    db().query(
      `SELECT team, rank, situation, leans_pass AS "leansPass", passes, calls, expected, season_passes AS "seasonPasses",
         season_calls AS "seasonCalls", season_expected AS "seasonExpected", habit, chance, play_ids AS "playIds"
       FROM tell WHERE game_id = $1 ORDER BY rank`,
      [id],
    ),
  ]);
  const order = [game.away, game.home];
  return {
    game,
    teams: teams.rows
      .sort((a, b) => order.indexOf(a.team) - order.indexOf(b.team))
      .map((t) => ({
        ...t,
        plays: plays.rows.filter((p) => p.offense === t.team),
        tells: tells.rows.filter((x) => x.team === t.team),
      })),
  };
}

const TEAM_SEASON = `season, team, rank, games, calls, guessed, expected_guessed AS "expectedGuessed", gap, margin, epa`;

/** Every ranked season, newest first. Empty until `tell-meter load` has filled the season tables. */
export async function rankedSeasons(): Promise<number[]> {
  try {
    const r = await db().query("SELECT DISTINCT season FROM team_season ORDER BY season DESC");
    return r.rows.map((x) => x.season);
  } catch (e) {
    if (isUnloaded(e)) return [];
    throw e;
  }
}

export async function ranking(season: number): Promise<TeamSeason[]> {
  return (await db().query(`SELECT ${TEAM_SEASON} FROM team_season WHERE season = $1 ORDER BY rank`, [season])).rows;
}

export type TeamGameRow = {
  id: string;
  week: number;
  phase: string;
  opponent: string;
  atHome: boolean;
  points: number;
  allowed: number;
  gap: number;
};

export async function teamSeason(season: number, team: string) {
  const [games, habits] = await Promise.all([
    db().query(
      `SELECT g.id, g.week, g.phase, g.home = $2 AS "atHome",
         CASE WHEN g.home = $2 THEN g.away ELSE g.home END AS opponent,
         CASE WHEN g.home = $2 THEN g.home_score ELSE g.away_score END AS points,
         CASE WHEN g.home = $2 THEN g.away_score ELSE g.home_score END AS allowed,
         t.guessed - t.expected_guessed AS gap
       FROM team_game t JOIN game g ON g.id = t.game_id
       WHERE g.season = $1 AND t.team = $2 ORDER BY g.week`,
      [season, team],
    ),
    db().query(
      `SELECT rank, situation, leans_pass AS "leansPass", passes, calls, expected, games_leaned AS "gamesLeaned", games
       FROM habit WHERE season = $1 AND team = $2 ORDER BY rank`,
      [season, team],
    ),
  ]);
  return { games: games.rows as TeamGameRow[], habits: habits.rows as Habit[] };
}

/** Each team's habits so far. Empty until `tell-meter load` has filled the table; the calculator still works. */
export async function calculatorTeams() {
  try {
    const r = await db().query(
      `SELECT team, season, games, leans, run_defense AS "runDefense", pass_defense AS "passDefense"
       FROM calculator_team`,
    );
    return r.rows as { team: string; season: number; games: number; leans: Record<string, number>; runDefense: number; passDefense: number }[];
  } catch (e) {
    if (isUnloaded(e)) return [];
    throw e;
  }
}
