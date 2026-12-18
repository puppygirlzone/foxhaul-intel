import { expect, test } from "@playwright/test";

async function overflow(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test("route check fits at desktop and narrow widths", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?fixture=1");
  await expect(page.locator(".badge", { hasText: "Haul loss" })).toBeVisible();
  await expect(page.locator(".badge", { hasText: /^Camp$/ })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 800, height: 800 });
  await page.getByRole("button", { name: "Logs" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});
