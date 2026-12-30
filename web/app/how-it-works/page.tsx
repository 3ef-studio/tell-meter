import type { Metadata } from "next";
import calculator from "@/lib/calculator-tests.json";
import impact from "@/lib/impact.json";
import metrics from "@/lib/metrics.json";
import { pct } from "@/lib/report";

export const metadata: Metadata = { title: "How it works" };

export default function HowItWorks() {
  return (
    <div className="prose">
      <h1>How it works</h1>
      <p>
        A model estimates the chance of a pass before each snap from down, distance, field position, score, clock,
        timeouts, the betting line, formation, and the last two calls of the drive. It never knows which team has the
        ball, so it stands for what a well-prepared defense would expect from any offense.
      </p>
      <h2>How good is it?</h2>
      <p>Each season is scored only by a model trained on earlier seasons.</p>
      <table>
        <thead><tr><th>Season</th><th>Calls</th><th>Guessed right</th><th>Down and distance alone</th></tr></thead>
        <tbody>
          {metrics.map((m) => (
            <tr key={m.season}>
              <td>{m.season}</td><td>{m.plays.toLocaleString("en-US")}</td><td>{pct(m.model)}</td><td>{pct(m.baseline)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>The 0 to 100 number</h2>
      <p>
        It ranks an offense&apos;s game against every other since 2022 by how surprising its calls were. A team that
        trails all day passes a lot and scores as easy to read, so the report also says how much of the number came from
        the situations and how much from the team.
      </p>
      <h2>Which tells to believe</h2>
      <p>
        A game has only about 60 calls, and slicing them many ways always turns up something one-sided. Every tell is
        compared with 200 replays of the same game, with calls drawn at random from the model&apos;s own chances.
      </p>
      <ul>
        <li><b>Season habit:</b> the lean was already there in earlier games. These do carry over to later games.</li>
        <li><b>New this game:</b> not an established habit, but stronger than luck shows in 90% of games.</li>
        <li><b>Could be luck:</b> interesting, not evidence.</li>
      </ul>
      <h2>Season rankings</h2>
      <p>
        Teams are ranked by how much more often they were guessed than a team following league habits in the same spots.
        The plain share guessed would be unfair: a team that is losing has to pass, and everyone knows it.
      </p>
      <p>
        Season habits are held to a higher bar than the tells in a single game. About {Math.round(impact.habits_per_season)} are
        listed per season, against about {Math.round(impact.habits_per_season_by_chance)} that luck would produce. Of the
        habits visible in the first 8 weeks, {pct(impact.habits_hold_up.same_direction)} leaned the same way afterwards,
        though less strongly.
      </p>
      <h2>The calculator</h2>
      <p>
        It uses a smaller model that only needs what you can enter, then adjusts for how the offense has played this
        season. Tested on seasons it had not seen, it guessed{" "}
        {calculator.map((c) => `${pct(c.with_team.accuracy)} of ${c.season} calls`).join(" and ")} once the formation was
        known, and {calculator.map((c) => pct(c.before_formation.accuracy)).join(" and ")} before that.
      </p>
      <h2>What it can&apos;t see</h2>
      <p>
        The model can&apos;t see personnel, motion, or how linemen set their feet. A real tell may be missing here, and
        a defense sees more than this does.
      </p>
    </div>
  );
}
