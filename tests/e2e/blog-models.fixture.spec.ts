// 3D models in posts (PRD-0002, tickets #95, #96 and #97). Runs on the fixture build: the post "blog-engine-fixture" has
// two model figures that name tests/fixtures/post-images/blog-engine-fixture/teapot.glb, with its still picture
// teapot.webp. The viewer needs WebGL, which headless Chromium provides in software.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { viewerChunks } from "./model-budget";
import { watch } from "./watch";

const POST = "/blog/blog-engine-fixture/";
const MODEL = "/blog/blog-engine-fixture/teapot.glb";
const STILL = "/blog/blog-engine-fixture/teapot.webp";
const CAPTION = "Figure 2: a procedural teapot, the test model.";
const START = /^View in 3D/;

const models = (page: Page) => page.locator("figure[data-model]");
const plateOf = (figure: Locator) => figure.locator("> div:first-child");

test("each model figure shows its still picture, the model's address and the caption", async ({ page }) => {
  const problems = watch(page);
  page.on("requestfailed", (request) => problems.push(request.url()));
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

test("the figures fit at 320 px and show the still picture without JavaScript or a button", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
    viewport: { width: 320, height: 640 },
  });
  const page = await context.newPage();
  await page.goto(POST);
  await expect(models(page)).toHaveCount(2);
  const first = models(page).first();
  await first.scrollIntoViewIfNeeded();
  await expect(first.locator("img")).toBeVisible();
  await expect(page.getByRole("button", { name: START })).toHaveCount(0);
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

test("pressing View in 3D shows the model in the picture's place, and the keyboard turns it", async ({ page }) => {
  const problems = watch(page);
  page.on("requestfailed", (request) => problems.push(request.url()));
  await page.goto(POST);
  const first = models(page).first();
  await first.scrollIntoViewIfNeeded();
  const before = await first.boundingBox();
  const plateBefore = await plateOf(first).boundingBox();
  await first.getByRole("button", { name: START }).click();
  const canvas = first.locator("canvas");
  await expect(canvas).toBeVisible();
  await expect(canvas).toBeFocused();
  await expect(canvas).toHaveAttribute("aria-label", /^3D model: A blue teapot/);
  expect(await plateOf(first).boundingBox()).toEqual(plateBefore);
  expect(await first.boundingBox()).toEqual(before);
  await expect(page.getByText(/Drag to rotate/)).toBeVisible();
  // Home resets the view and ends the slow rotation, so the next two pictures differ only by the arrow keys.
  await page.keyboard.press("Home");
  await page.waitForTimeout(300);
  const reset = await canvas.screenshot();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(300);
  const turned = await canvas.screenshot();
  expect(reset.equals(turned)).toBe(false);
  await page.keyboard.press("Home");
  await page.waitForTimeout(300);
  expect((await canvas.screenshot()).equals(reset)).toBe(true); // Home returns to the same view
  expect(problems).toEqual([]);
});

test("Escape and Show picture put the picture and the focus back; a second viewer stops the first", async ({
  page,
}) => {
  await page.goto(POST);
  const [first, second] = [models(page).nth(0), models(page).nth(1)];
  await first.scrollIntoViewIfNeeded();
  await first.getByRole("button", { name: START }).click();
  await expect(first.locator("canvas")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(first.getByRole("button", { name: START })).toBeFocused();

  await first.getByRole("button", { name: START }).click();
  await expect(first.locator("canvas")).toBeVisible();
  await second.scrollIntoViewIfNeeded();
  await second.getByRole("button", { name: START }).click();
  await expect(second.locator("canvas")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(1); // the first one stopped
  await expect(first.getByRole("button", { name: START })).toBeVisible();
  await second.getByRole("button", { name: "Show picture" }).click();
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("the model turns slowly by itself, unless the reader prefers reduced motion", async ({ page }) => {
  const standsStill = async (reduced: boolean) => {
    await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
    await page.goto(POST);
    const figure = models(page).first();
    await figure.scrollIntoViewIfNeeded();
    await figure.getByRole("button", { name: START }).click();
    const canvas = figure.locator("canvas");
    await expect(canvas).toBeVisible();
    await page.waitForTimeout(500);
    const before = await canvas.screenshot();
    await page.waitForTimeout(1500);
    return before.equals(await canvas.screenshot());
  };
  expect(await standsStill(false)).toBe(false);
  expect(await standsStill(true)).toBe(true);
});

test("when the model cannot load or WebGL is missing, the picture stays with a note, and the button works again", async ({
  page,
}) => {
  // The visible note; a live region with the same text announces it to a screen reader.
  const note = page.locator("p").filter({ hasText: "The 3D model could not be shown." });
  await page.route("**/teapot.glb", (route) => route.abort());
  await page.goto(POST);
  const first = models(page).first();
  await first.scrollIntoViewIfNeeded();
  await first.getByRole("button", { name: START }).click();
  await expect(note).toBeVisible();
  await expect(first.locator("img")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.unroute("**/teapot.glb");
  await first.getByRole("button", { name: START }).click();
  await expect(first.locator("canvas")).toBeVisible(); // the retry works once the file is reachable
  await expect(note).toHaveCount(0);

  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  await models(page).first().scrollIntoViewIfNeeded();
  await models(page).first().getByRole("button", { name: START }).click();
  await expect(note).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("Show picture cancels a load in progress, takes the focus meanwhile, and leaves no viewer behind", async ({
  page,
}) => {
  await page.route("**/teapot.glb", async (route) => {
    await new Promise((done) => setTimeout(done, 1500)); // a slow model
    await route.continue();
  });
  await page.goto(POST);
  const first = models(page).first();
  await first.scrollIntoViewIfNeeded();
  await first.getByRole("button", { name: START }).click();
  const stop = first.getByRole("button", { name: "Show picture" });
  await expect(stop).toBeFocused(); // the start button went away, so focus must not fall to the page
  await expect(page.getByRole("status").filter({ hasText: "Loading 3D model" })).toHaveCount(1);
  await stop.click();
  await expect(first.getByRole("button", { name: START })).toBeFocused();
  await page.waitForTimeout(2500); // the slow model finishes after the cancel
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.locator("p").filter({ hasText: "The 3D model could not be shown." })).toHaveCount(0);
  await expect(first.locator("img")).toBeVisible();
});

test("the viewer chunk is requested on the first press and not before", async ({ page }) => {
  const requested: string[] = [];
  page.on("request", (request) => request.url().endsWith(".js") && requested.push(request.url()));
  await page.goto(POST, { waitUntil: "networkidle" });
  const [chunk] = viewerChunks();
  const viewerRequests = () => requested.filter((url) => new URL(url).pathname.endsWith(`/${chunk.name}`));
  expect(viewerRequests()).toHaveLength(0);
  const first = models(page).first();
  await first.scrollIntoViewIfNeeded();
  await first.getByRole("button", { name: START }).click();
  await expect(first.locator("canvas")).toBeVisible();
  expect(viewerRequests()).toHaveLength(1);
});
