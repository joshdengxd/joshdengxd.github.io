// Post page layout on the fixture build (ticket #120): pictures, 3D models and code blocks stay in the body column,
// clear of the rail; a post with fewer than two sections has no "On this page" list.
import { expect, test } from "@playwright/test";
import { watch } from "./watch";

test("pictures, models and code blocks stay in the body column at 1440px", async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/blog/blog-engine-fixture/");
  const rail = await page.locator("article aside").boundingBox();
  expect(rail).not.toBeNull();
  const boxes = await page
    .locator("article aside + div")
    .locator("pre, figure, table")
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().right));
  expect(boxes.length).toBeGreaterThan(3);
  for (const right of boxes) {
    expect(right).toBeLessThanOrEqual(rail!.x);
  }
  const start = page.getByRole("button", { name: /view in 3d/i }).first();
  await start.scrollIntoViewIfNeeded();
  await start.click();
  await expect(page.getByRole("button", { name: /show picture/i }).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test("a post with fewer than two sections has no On this page list", async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/blog/blog-engine-fixture-early/");
  await expect(page.locator("article aside time")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "On this page" })).toHaveCount(0);
  expect(problems).toEqual([]);
});
