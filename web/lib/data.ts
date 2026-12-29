import "server-only";
import { Pool } from "pg";
import { databaseUrl, isUnloaded } from "./connection";
import type { Play, Tell } from "./report";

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
