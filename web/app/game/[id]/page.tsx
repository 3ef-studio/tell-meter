import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GameSheets } from "@/components/GameSheets";
import { gameReport } from "@/lib/data";
import { teamName, weekName } from "@/lib/teams";

const load = cache(gameReport);

export async function generateMetadata({ params }: PageProps<"/game/[id]">): Promise<Metadata> {
  const r = await load((await params).id);
  return { title: r ? `${teamName(r.game.away)} at ${teamName(r.game.home)}` : "Game not found" };
}

export default async function GamePage({ params }: PageProps<"/game/[id]">) {
  const r = await load((await params).id);
  if (!r) notFound();
  const { game, teams } = r;
  const date = new Date(`${game.date}T12:00:00Z`).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  return (
    <>
      <Link className="back" href={`/?season=${game.season}&week=${game.week}`}>
        All games, {weekName(game.season, game.week, game.phase)} {game.season}
      </Link>
      <h1 className="score">
        <span>{teamName(game.away)} <b>{game.awayScore}</b></span>
        <span>{teamName(game.home)} <b>{game.homeScore}</b></span>
      </h1>
      <p className="when">Final, {date}</p>
      <GameSheets sheets={teams.map((t) => ({ ...t, season: game.season, name: teamName(t.team) }))} />
    </>
  );
}
