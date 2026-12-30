import { expect, test } from "@playwright/test";

test("entering a situation changes the prediction", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Calculator" }).click();
  const head = page.locator(".answer-head b");
  await page.getByLabel("Offense").selectOption({ label: "Lions" });
  await expect(page.getByText(/The Lions have|The Lions play/)).toBeVisible();
  await page.getByRole("button", { name: "4th" }).last().click();
  await page.getByRole("slider", { name: /Score/ }).fill("10");
  await page.getByRole("slider", { name: /Clock/ }).fill("4");
  await expect(head).toHaveText(/^Run \d+%$/);
  await page.getByRole("slider", { name: /Score/ }).fill("-10");
  await expect(head).toHaveText(/^Pass \d+%$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("the defense is shown but doesn't move the number", async ({ page }) => {
  await page.goto("/calculator?offense=KC");
  await expect(page.getByLabel("Offense")).toHaveValue("KC");
  const before = await page.locator(".answer").textContent();
  await page.getByLabel("Defense").selectOption({ label: "Bears" });
  await expect(page.getByText(/the Bears have the/)).toBeVisible();
  expect(await page.locator(".answer").textContent()).toBe(before);
});

test("distance can't pass the goal line", async ({ page }) => {
  await page.goto("/calculator");
  await page.getByRole("slider", { name: /Ball on/ }).fill("96");
  await expect(page.getByText("Goal, 4")).toBeVisible();
});
