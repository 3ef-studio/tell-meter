import { expect, test } from "@playwright/test";

const noSideScroll = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test("pick a week, open a game, follow a tell to its calls", async ({ page }) => {
  await page.goto("/?season=2026&week=16");
  await expect(page.getByRole("heading", { name: "Week 16, 2026 season" })).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  await page.getByRole("link", { name: /Commanders/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Commanders");

  const sheet = page.getByRole("article", { name: "Commanders offense" });
  await expect(sheet.getByRole("heading", { name: /to read/ })).toBeVisible();
  const cells = sheet.locator(".cells .cell");
  const total = await cells.count();
  expect(total).toBeGreaterThan(30);

  const show = sheet.getByRole("button", { name: /Show these \d+ calls/ }).first();
  const size = Number((await show.textContent())!.match(/\d+/)![0]);
  await show.click();
  await expect(sheet.locator(".cells .cell:not(.dim)")).toHaveCount(size);
  await sheet.locator(".cells .cell:not(.dim)").first().click();
  await expect(sheet.getByText("Chance of a pass before the snap")).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
});

test("both offenses can be reached", async ({ page, viewport }) => {
  await page.goto("/game/2026_16_WAS_MIN");
  const home = page.getByRole("article", { name: "Vikings offense" });
  if (viewport!.width < 800) {
    await expect(home).toBeHidden();
    await page.getByRole("button", { name: "Vikings offense" }).click();
  }
  await expect(home).toBeVisible();
});

test("unknown games and odd addresses are handled", async ({ page }) => {
  const r = await page.goto("/game/nope");
  expect(r!.status()).toBe(404);
  await expect(page.getByText("That game isn't here")).toBeVisible();
  await page.goto("/?season=abc&week=99");
  await expect(page.locator(".games li").first()).toBeVisible();
});
