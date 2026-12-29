import { expect, test } from "@playwright/test";

const noSideScroll = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test("rankings lead to a team, its habits and a game", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Season", exact: true }).click();
  await expect(page.locator(".ranks li")).toHaveCount(32);
  expect(await noSideScroll(page)).toBe(true);
  await page.locator(".ranks").getByRole("link", { name: /Lions/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lions" })).toBeVisible();
  await expect(page.getByText(/They leaned this way in \d+ of \d+ games/).first()).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  await page.locator(".trend a").first().click();
  await expect(page).toHaveURL(/\/game\/2026_/);
});

test("the chart names the team you pick", async ({ page }) => {
  await page.goto("/season?season=2025");
  await page.getByRole("button", { name: /^Chiefs,/ }).focus();
  await expect(page.locator(".scatter figcaption")).toContainText("Chiefs");
});

test("a game links to the team's season", async ({ page }) => {
  await page.goto("/game/2025_10_LA_SF");
  await page.getByRole("link", { name: "Rams in the 2025 season" }).click();
  await expect(page).toHaveURL(/\/team\/LA\?season=2025/);
});

test("unknown teams and seasons are handled", async ({ page }) => {
  expect((await page.goto("/team/XYZ"))!.status()).toBe(404);
  await page.goto("/season?season=1999");
  await expect(page.locator(".ranks li")).toHaveCount(32);
});
