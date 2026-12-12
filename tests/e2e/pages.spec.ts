// The v1 pages in a browser (both builds): reachable from the navigation and the Projects index, the project pages
// and their repo links, the home sections, and the worked example on How this site is built.
import { expect, test, type Page } from "@playwright/test";
import { watch } from "./watch";
import { NEW_TAB_NOTE } from "../../lib/external-links";
import { PROJECTS } from "../../lib/projects";
import { EXAMPLE_PR_URL, EXAMPLE_TICKET_URL, MERGED_PRS_URL, PROJECT_BOARD_URL, SITE_REPO_URL } from "../../lib/site";
import { SKILLS } from "../../lib/skills";
import { EXAMPLE_CLOSE, EXAMPLE_STEPS, EXAMPLE_TITLE } from "../how-example-text";

const REPOS = {
  "josh-shared-skills": "https://github.com/joshdengxd/josh-shared-skills",
  "job-search-skills": "https://github.com/joshdengxd/job-search-skills",
  "this-site": "https://github.com/joshdengxd/joshdengxd.github.io",
};

const nav = (page: Page) => page.getByRole("navigation", { name: "Main" }).filter({ visible: true });

test.describe("each page is reachable from the navigation", () => {
  for (const [label, path, heading] of [
    ["About", "/about/", "About"],
    ["Projects", "/projects/", "Projects"],
    ["How this site is built", "/how-this-site-is-built/", "How this site is built"],
  ] as const) {
    test(`${label}: link from home, 200, its title, indexable, a sitemap entry`, async ({ page, request }) => {
      const problems = watch(page);
      await page.goto("/");
      await nav(page).getByRole("link", { name: label, exact: true }).click();
      await expect(page).toHaveURL(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(page).toHaveTitle(`${heading} · Xindong Deng (Josh)`);
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
      expect((await page.goto(path))?.status()).toBe(200);
      expect(await (await request.get("/sitemap.xml")).text()).toContain(
        `<loc>https://joshdengxd.github.io${path}</loc>`,
      );
      expect(problems).toEqual([]);
    });
  }
});

test.describe("projects", () => {
  test("the index has one card per project, each linking to its page", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/projects/");
    const cards = page.locator("article[data-project]");
    await expect(cards).toHaveCount(PROJECTS.length);
    for (const p of PROJECTS) {
      const card = page.locator(`article[data-project="${p.slug}"]`);
      await expect(card).toContainText(p.summary);
      const link = card.getByRole("link", { name: p.name });
      await expect(link).toHaveAttribute("href", `/projects/${p.slug}/`);
      await link.click();
      await expect(page).toHaveURL(`/projects/${p.slug}/`);
      await expect(page.getByRole("heading", { level: 1, name: p.name })).toBeVisible();
      await page.goBack();
    }
    expect(problems).toEqual([]);
  });

  for (const [slug, repo] of Object.entries(REPOS)) {
    test(`/projects/${slug}/ links its GitHub repo and is indexable with its own metadata`, async ({
      page,
      request,
    }) => {
      const problems = watch(page);
      const res = await page.goto(`/projects/${slug}/`);
      expect(res?.status()).toBe(200);
      const project = PROJECTS.find((p) => p.slug === slug)!;
      expect(project.repoUrl).toBe(repo);
      await expect(page.getByRole("link", { name: `${project.name} on GitHub` })).toHaveAttribute("href", repo);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", project.summary);
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
      await expect(page.locator("[data-placeholder]")).toHaveCount(0);
      for (const text of [
        ...project.whatItDoes,
        ...project.howItWorks.map(({ text }) => text),
        ...project.whyItExists,
      ]) {
        await expect(page.getByText(text, { exact: true })).toBeVisible();
      }
      expect(await (await request.get("/sitemap.xml")).text()).toContain(`/projects/${slug}/</loc>`);
      expect(problems).toEqual([]);
    });
  }

  test("the written project texts show with JavaScript off", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const slug of ["josh-shared-skills", "job-search-skills", "this-site"]) {
      await page.goto(`/projects/${slug}/`);
      const project = PROJECTS.find((p) => p.slug === slug)!;
      await expect(page.locator("[data-placeholder]")).toHaveCount(0);
      for (const text of [
        ...project.whatItDoes,
        ...project.howItWorks.map(({ text }) => text),
        ...project.whyItExists,
      ]) {
        await expect(page.getByText(text, { exact: true })).toBeVisible();
      }
    }
    await context.close();
  });

  for (const javaScriptEnabled of [true, false]) {
    for (const theme of ["dark", "light"]) {
      for (const width of [320, 390, 1440]) {
        test(`project explanations: ${width}px, ${theme}, JavaScript ${javaScriptEnabled}`, async ({
          browser,
          baseURL,
        }) => {
          const context = await browser.newContext({ baseURL, javaScriptEnabled, viewport: { width, height: 900 } });
          if (javaScriptEnabled && theme === "light") {
            await context.addInitScript(() => localStorage.setItem("theme", "light"));
          }
          const page = await context.newPage();
          const problems = watch(page);
          for (const project of PROJECTS) {
            await page.goto(`/projects/${project.slug}/`);
            // Without JS the default is dark; CSS still needs to work when the light theme is present.
            if (!javaScriptEnabled && theme === "light") {
              await page.locator("html").evaluate((html) => html.setAttribute("data-theme", "light"));
            }
            const how = page.getByRole("region", { name: "How it works" });
            await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
            await expect(how).toBeVisible();
            for (const { text } of project.howItWorks) {
              await expect(how.getByText(text, { exact: true })).toBeVisible();
            }
            for (const { label, href } of project.guideLinks) {
              await expect(how.getByRole("link", { name: label })).toHaveAttribute("href", href);
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
            if (project.diagram) {
              const image = how.getByRole("img", { name: project.diagram.alt });
              await expect(image).toBeVisible();
              await expect(image).toHaveAttribute("src", project.diagram.src);
              expect(await image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
              const fullSize = how.getByRole("link", { name: "Open full-size diagram" });
              await expect(fullSize).toHaveAttribute("href", project.diagram.src);
              await fullSize.focus();
              await expect(fullSize).toBeFocused();
              const asset = await context.request.get(project.diagram.src);
              expect(asset.status()).toBe(200);
              expect(asset.headers()["content-type"]).toContain("image/svg+xml");
              await fullSize.press("Enter");
              await expect(page).toHaveURL(project.diagram.src);
              await page.goBack();
            }
          }
          expect(problems).toEqual([]);
          await context.close();
        });
      }
    }
  }

  test("an unknown project is the 404 page", async ({ page }) => {
    expect((await page.goto("/projects/no-such-project/"))?.status()).toBe(404);
  });
});

test.describe("home", () => {
  test("the personal introduction precedes the latest post and profile links remain in navigation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const problems = watch(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Josh\s*Deng/);
    await expect(page.getByText(/under construction/i)).toHaveCount(0);
    const intro = page.getByRole("region", { name: "Intro" });
    await expect(intro.locator("[data-placeholder]")).toHaveCount(0);
    await expect(intro).toHaveText(
      "Xindong Deng (Josh). A software developer since 2018 and an AI-native builder, in Alberta, Canada.",
    );

    await expect(page.locator("main section").first()).toHaveAccessibleName("Intro");
    for (const name of ["Focus", "Featured repos"]) {
      await expect(page.getByRole("region", { name })).toHaveCount(0);
    }
    await expect(page.getByRole("region", { name: "Latest post", exact: true })).toBeVisible();
    await expect(
      page.getByRole("banner").getByRole("link", { name: "GitHub" }).filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("banner").getByRole("link", { name: "LinkedIn" }).filter({ visible: true }),
    ).toBeVisible();
    expect(problems).toEqual([]);
  });

  for (const width of [320, 390, 1440]) {
    test(`the home page at ${width}px: no horizontal overflow; the name, then the intro under it, then navigation utilities`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: width > 500 ? 900 : 844 });
      await page.goto("/");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(
        0,
      );
      // Read both boxes in one frame: hydration replaces expanded fallback navigation.
      const [name, intro] = await page.evaluate(() =>
        ["h1", "section[aria-label=Intro]"].map((selector) => {
          const r = document.querySelector(selector)!.getBoundingClientRect();
          return { top: r.top, bottom: r.bottom };
        }),
      );
      expect(intro.top, "the intro is under the name").toBeGreaterThanOrEqual(name.bottom - 1);
      await expect(page.getByRole("contentinfo")).toHaveCount(0);
    });
  }
});

for (const javaScriptEnabled of [true, false]) {
  test.describe(`JavaScript ${javaScriptEnabled ? "on" : "off"}: home and About after the removals`, () => {
    test.use({ javaScriptEnabled });

    test("only the newest blog index entry appears on the homepage with the archive link", async ({ page }) => {
      await page.goto("/blog/");
      const readPosts = async (items: ReturnType<Page["locator"]>) => {
        const firstDate = items.first().locator("time");
        await expect(firstDate).toBeVisible();
        if (javaScriptEnabled) {
          await expect(firstDate).not.toContainText("(UTC)");
        } else {
          await expect(firstDate).toContainText("(UTC)");
        }
        return items.evaluateAll((nodes) =>
          nodes.map((node) => ({
            title: node.querySelector("h2 a, h3 a")?.textContent,
            href: node.querySelector("h2 a, h3 a")?.getAttribute("href"),
            date: node.querySelector("time")?.textContent,
            summary: node.querySelector("p:last-of-type")?.textContent,
          })),
        );
      };
      const expected = (await readPosts(page.locator("main li > article"))).slice(0, 1);
      await page.goto("/");
      const latest = page.getByRole("region", { name: "Latest post", exact: true });
      expect(await readPosts(latest.locator("li > article"))).toEqual(expected);
      await expect(latest.getByRole("link").last()).toHaveText("All blog posts");
      await expect(latest.getByRole("link").last()).toHaveAttribute("href", "/blog/");
      await expect(page.getByRole("contentinfo")).toHaveCount(0);
      const footer = page.getByRole("banner");
      await expect(footer.getByRole("link", { name: "GitHub" }).filter({ visible: true })).toBeVisible();
      await expect(footer.getByRole("link", { name: "LinkedIn" }).filter({ visible: true })).toBeVisible();
    });

    test("/ shows the written intro word for word, with no Placeholder label", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("region", { name: "Intro" })).toHaveText(
        "Xindong Deng (Josh). A software developer since 2018 and an AI-native builder, in Alberta, Canada.",
      );
      await expect(page.locator("[data-placeholder]")).toHaveCount(0);
      await expect(page.getByText("Placeholder:")).toHaveCount(0);
    });

    test("/about/ has no Links section and no GitHub or LinkedIn link in its main content (only the two names in the text); navigation profile links stay", async ({
      page,
    }) => {
      await page.goto("/about/");
      await expect(page.getByRole("heading", { level: 2 })).toHaveText([
        "Background",
        "What I am learning",
        "How I work",
      ]);
      await expect(page.getByRole("heading", { name: "Links" })).toHaveCount(0);
      await expect(page.locator("main a")).toHaveText([
        "Matt Pocock (opens in a new tab)",
        "Lauren Tan (opens in a new tab)",
      ]);
      await expect(page.getByRole("contentinfo")).toHaveCount(0);
      const footer = page.getByRole("banner");
      await expect(footer.getByRole("link", { name: "GitHub" }).filter({ visible: true })).toBeVisible();
      await expect(footer.getByRole("link", { name: "LinkedIn" }).filter({ visible: true })).toBeVisible();
    });
  });
}

for (const javaScriptEnabled of [true, false]) {
  test.describe(`JavaScript ${javaScriptEnabled ? "on" : "off"}: the worked example on How this site is built`, () => {
    test.use({ javaScriptEnabled });

    test("one real ticket, word for word, after the cycle in Workflow, linking its ticket and PR; no placeholder", async ({
      page,
    }) => {
      await page.goto("/how-this-site-is-built/");
      const workflow = page.getByRole("region", { name: "Workflow" });
      const example = workflow.locator("[data-example]");
      await expect(example).toHaveCount(1);
      // After the cycle list: the cycle's ol comes first in the section, the example follows it.
      expect(
        await workflow.evaluate((s) => {
          const ol = s.querySelector("ol");
          const ex = s.querySelector("[data-example]");
          return (
            !!ol && !!ex && !ex.contains(ol) && !!(ol.compareDocumentPosition(ex) & Node.DOCUMENT_POSITION_FOLLOWING)
          );
        }),
      ).toBe(true);
      await expect(example.getByRole("heading", { level: 3 })).toHaveText(EXAMPLE_TITLE);
      const rows = example.getByRole("listitem");
      await expect(rows).toHaveCount(EXAMPLE_STEPS.length);
      for (const [i, [skill, step]] of EXAMPLE_STEPS.entries()) {
        await expect(rows.nth(i).locator("code")).toHaveText(skill);
        await expect(rows.nth(i).locator("span")).toHaveText(step);
      }
      const close = example.locator("p");
      await expect(close).toBeVisible();
      expect((await close.textContent())?.split(NEW_TAB_NOTE).join("")).toBe(EXAMPLE_CLOSE);
      for (const [name, href] of [
        ["The ticket", EXAMPLE_TICKET_URL],
        ["its pull request", EXAMPLE_PR_URL],
      ] as const) {
        const link = close.getByRole("link", { name: `${name}${NEW_TAB_NOTE}`, exact: true });
        await expect(link).toHaveAttribute("href", href);
        await expect(link).toHaveAttribute("target", "_blank");
      }
      await expect(page.locator("[data-placeholder]")).toHaveCount(0);
      await expect(page.getByText("Placeholder:")).toHaveCount(0);
    });
  });
}

test.describe("how this site is built", () => {
  test("no issue or PR numbers, the installed skills, and the three record links", async ({ page }) => {
    await page.goto("/how-this-site-is-built/");
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      "Workflow",
      "Skills used",
      "What it is made of",
      "The record",
    ]);
    await expect(page.locator("[data-part]")).toHaveCount(0);
    // The only issue or PR links are the worked example's two, and they sit inside it.
    const numbered = await page
      .locator("main a")
      .evaluateAll((as) =>
        as
          .map((a) => ({ href: a.getAttribute("href") ?? "", inExample: !!a.closest("[data-example]") }))
          .filter(({ href }) => /#\d+|\/(issues|pull)\/\d+/.test(href)),
      );
    expect(numbered).toEqual([
      { href: EXAMPLE_TICKET_URL, inExample: true },
      { href: EXAMPLE_PR_URL, inExample: true },
    ]);
    await expect(page.locator("main")).not.toContainText(/#\d+/);
    for (const name of Object.keys(SKILLS)) {
      await expect(page.locator("[data-skill-group] code", { hasText: new RegExp(`^${name}$`) })).toHaveCount(1);
    }
    await expect(page.getByRole("link", { name: "Project board" })).toHaveAttribute("href", PROJECT_BOARD_URL);
    await expect(page.getByRole("link", { name: "Merged pull requests" })).toHaveAttribute("href", MERGED_PRS_URL);
    await expect(page.getByRole("link", { name: "Repository" })).toHaveAttribute("href", SITE_REPO_URL);
  });
});

test.describe("shared-skills related reading", () => {
  test.use({ javaScriptEnabled: false });

  test("the verification passage links to the agent-trust essay by keyboard", async ({ page }) => {
    await page.goto("/projects/josh-shared-skills/");
    const how = page.getByRole("region", { name: "How it works" });
    const passage = how
      .locator("p")
      .filter({ hasText: "Fresh agents independently verify the behaviour and review the code." });
    const label = "How I ask coding agents to check their own work";
    const nextBlock = passage.locator("xpath=following-sibling::*[1]");
    const link = nextBlock.getByRole("link", { name: label, exact: true });
    await expect(page.getByRole("link", { name: label, exact: true })).toHaveCount(1);
    await expect(link).toHaveText(label);
    await expect(link).toHaveAttribute("href", "/blog/how-do-i-trust-my-agents-more/");
    await expect(nextBlock.locator("xpath=following-sibling::*[1]")).toContainText("Landing checks the pull request");
    await how.getByRole("link", { name: "Open full-size diagram" }).focus();
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/blog/how-do-i-trust-my-agents-more/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("How do I trust my agents more?");
  });
});
