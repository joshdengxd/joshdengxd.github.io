// 3D models in posts (PRD-0002, ticket #95). Runs on the fixture build: the post "blog-engine-fixture" has two model
// figures that name tests/fixtures/post-images/blog-engine-fixture/teapot.glb, with its still picture teapot.webp.
import { expect, test, type Page } from "@playwright/test";
import { watch } from "./watch";

const POST = "/blog/blog-engine-fixture/";
const MODEL = "/blog/blog-engine-fixture/teapot.glb";
const STILL = "/blog/blog-engine-fixture/teapot.webp";
const CAPTION = "Figure 2: a procedural teapot, the test model.";

const models = (page: Page) => page.locator("figure[data-model]");

test("each model figure shows its still picture, the model's address and the caption", async ({ page }) => {
  const problems = watch(page);
  await page.goto(POST);
  await expect(models(page)).toHaveCount(2);
  const first = models(page).first();
  await first.scrollIntoViewIfNeeded();
  await expect(first).toHaveAttribute("data-model", MODEL);
  await expect(first.locator("figcaption")).toHaveText(CAPTION);
  const still = first.locator("img");
  await expect(still).toHaveAttribute("src", STILL);
  await expect(still).toHaveAttribute("width", "640");
  await expect(still).toHaveAttribute("height", "480");
  await expect.poll(() => still.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(640);
  await expect(models(page).nth(1).locator("figcaption")).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("the figures fit at 320 px and show the still picture without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
    viewport: { width: 320, height: 640 },
  });
  const page = await context.newPage();
  await page.goto(POST);
  const first = models(page).first();
  await first.scrollIntoViewIfNeeded();
  await expect(first.locator("img")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await context.close();
});

test("the model file is served from the post's folder", async ({ request }) => {
  const response = await request.get(MODEL);
  expect(response.status()).toBe(200);
  const body = await response.body();
  expect(body.subarray(0, 4).toString("latin1")).toBe("glTF");
});
