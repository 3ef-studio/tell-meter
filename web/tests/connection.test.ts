import { expect, it } from "vitest";
import { databaseUrl, isUnloaded } from "@/lib/connection";

const GOOD = "postgresql://user:hunter2@ep-x.neon.tech/db?sslmode=require";

it("accepts a connection string, with stray spaces", () => expect(databaseUrl(` ${GOOD}\n`)).toBe(GOOD));

it.each([`psql '${GOOD}'`, `"${GOOD}"`, `DATABASE_URL=${GOOD}`, "ep-x.neon.tech"])("explains a bad paste: %#", (v) => {
  expect(() => databaseUrl(v)).toThrow(/must start with postgresql/);
  try {
    databaseUrl(v);
  } catch (e) {
    expect(String(e)).not.toContain("hunter2");
  }
});

it("knows a missing table from other failures", () => {
  expect(isUnloaded({ code: "42P01" })).toBe(true);
  expect(isUnloaded(new Error("x"))).toBe(false);
});
