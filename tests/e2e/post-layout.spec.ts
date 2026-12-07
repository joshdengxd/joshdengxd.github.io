// Post page layout (ticket #120): from 75rem the body and a sticky rail (date, tags, "On this page") sit side by side
// under the title; below that one column with no "On this page" list. Runs on both builds against a published post.
import { expect, test, type Page } from "@playwright/test";
import { watch } from "./watch";

const POST = "/blog/agents-for-alignment-people-for-connection/";
const SECTIONS = [
  "A meeting every night",
  "A handoff package instead",
  "What goes into a handoff",
  "The next step: agents with their own inbox",
  "What I think changes",
];

const box = async (page: Page, selector: string) => {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) {
    throw new Error(`no box for ${selector}`);
  }
  return b;
};

for (const width of [1920, 1440]) {
  test(`at ${width}px the body and the rail sit side by side under the title`, async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(POST);
    const rail = page.getByRole("complementary", { name: "About this post" });
    const toc = rail.getByRole("navigation", { name: "On this page" });
    await expect(toc).toBeVisible();
    await expect(toc.getByRole("link")).toHaveText(SECTIONS);
    await expect(rail.locator("time")).toBeVisible();
    await expect(rail.getByRole("link", { name: "collaboration" })).toBeVisible();

    const title = await box(page, "h1");
    const body = await box(page, "article aside + div p");
    const side = await box(page, "article aside");
    expect(Math.abs(body.x - title.x)).toBeLessThan(2); // body starts under the title
    expect(side.x).toBeGreaterThan(body.x + body.width); // rail to the right of the text
    expect(Math.abs(side.y - body.y)).toBeLessThan(40); // and level with it
    const panel = await box(page, "body > * header:has(nav[aria-label='Main'])");
    expect(side.x + side.width).toBeLessThanOrEqual(panel.x + 1); // never over the navigation panel

    const size = await page
      .locator("article aside + div p")
      .first()
      .evaluate((p) => getComputedStyle(p).fontSize);
    expect(size).toBe(width === 1920 ? "20px" : "17px");
    const measure = await page
      .locator("article aside + div p")
      .first()
      .evaluate((p) => {
        const ch = parseFloat(getComputedStyle(p).fontSize) * 0.5;
        return p.getBoundingClientRect().width / ch;
      });
    expect(measure).toBeLessThanOrEqual(65 * 1.25); // 65ch, with room for the face's own ch width
    expect(problems).toEqual([]);
  });
}

test("each On this page link moves to its section, and the rail stays in view", async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(POST);
  const toc = page.getByRole("navigation", { name: "On this page" });
  for (const [i, name] of SECTIONS.entries()) {
    await toc.getByRole("link", { name }).click();
    const id = await page.getByRole("heading", { level: 2, name }).getAttribute("id");
    expect(id).toBeTruthy();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    if (i === SECTIONS.length - 1) {
      const side = await box(page, "article aside");
      expect(side.y).toBeGreaterThanOrEqual(0);
      expect(side.y).toBeLessThan(900);
    }
  }
  expect(problems).toEqual([]);
});

for (const width of [768, 375]) {
  test(`at ${width}px the page is one column with date and tags under the title`, async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(POST);
    await expect(page.getByRole("navigation", { name: "On this page" })).toBeHidden();
    const title = await box(page, "h1");
    const meta = await box(page, "article aside time");
    const body = await box(page, "article aside + div p");
    expect(meta.y).toBeGreaterThan(title.y + title.height - 1);
    expect(body.y).toBeGreaterThan(meta.y);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });
}
