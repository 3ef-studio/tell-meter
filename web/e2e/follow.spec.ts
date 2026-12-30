import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("following a game sets up each play, logs prices and survives a reload", async ({ page }) => {
  await page.goto("/calculator?offense=DET");
  await page.getByLabel("Defense").selectOption({ label: "Bears" });
  const follow = page.getByRole("region", { name: "Follow the game" });
  const choose = (name: string) => follow.getByRole("button", { name, exact: true }).click();

  await follow.getByText("Sportsbook prices").click();
  await follow.getByRole("textbox", { name: "Pass price" }).fill("120");
  await follow.getByRole("textbox", { name: "Run price" }).fill("120");
  await expect(follow.getByText("about 8.3%")).toBeVisible();
  await choose("Run");
  await follow.getByRole("slider", { name: /Yards gained/ }).fill("4");
  await choose("Save play");
  await expect(page.getByRole("slider", { name: /To go/ })).toHaveValue("6");
  await expect(page.getByRole("group", { name: "Down" }).getByRole("button", { name: "2nd" })).toHaveAttribute("aria-pressed", "true");
  await expect(follow.getByRole("textbox", { name: "Pass price" })).toHaveValue("");

  // A touchdown hands the ball over, and undo takes it back.
  await choose("Pass caught");
  await follow.getByRole("slider", { name: /Yards gained/ }).fill("71");
  await choose("Save play");
  await expect(page.getByLabel("Offense")).toHaveValue("CHI");
  await expect(page.getByText("Down 7", { exact: true })).toBeVisible();
  await choose("Undo");
  await expect(page.getByLabel("Offense")).toHaveValue("DET");
  await expect(follow.getByText(/Called \d of 1 right/)).toBeVisible();

  await page.reload();
  await expect(follow.getByText(/Called \d of 1 right/)).toBeVisible();
  await expect(page.getByRole("slider", { name: /To go/ })).toHaveValue("6");

  const [file] = await Promise.all([page.waitForEvent("download"), choose("Download")]);
  const lines = readFileSync((await file.path())!, "utf8").trim().split("\n");
  expect(lines).toHaveLength(2);
  expect(lines[1]).toContain(",DET,CHI,1,15,1,10,75,0,");
  expect(lines[1]).toContain(",-120,-120,");

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await choose("New game");
  await choose("Delete this log?");
  await page.reload();
  await expect(follow.getByText(/Called/)).toHaveCount(0);
});
