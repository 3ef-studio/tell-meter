import type { Metadata } from "next";
import { Calculator } from "@/components/Calculator";
import { calculatorTeams } from "@/lib/data";
import { teamName } from "@/lib/teams";

export const metadata: Metadata = {
  title: "Run or pass?",
  description: "Enter the situation and see the chance of a run or a pass.",
};

export default async function CalculatorPage({ searchParams }: PageProps<"/calculator">) {
  const query = await searchParams;
  const teams = (await calculatorTeams())
    .map((t) => ({ ...t, name: teamName(t.team) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const start = teams.find((t) => t.team === query.offense)?.team ?? null;
  return (
    <>
      <h1>Run or pass?</h1>
      {teams.length === 0 && (
        <p className="note">Team habits aren&apos;t loaded yet, so this shows what a typical team would do.</p>
      )}
      <Calculator teams={teams} start={start} />
    </>
  );
}
