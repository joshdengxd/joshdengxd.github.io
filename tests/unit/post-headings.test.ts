import { headingSlug, renderPostBody } from "@/lib/posts/markdown";

// Heading anchors and the "On this page" list (ticket #120).
describe("post heading ids", () => {
  it("gives every level-2 heading an id from its text and lists them in order", async () => {
    const { html, headings } = await renderPostBody(
      "## A meeting every night\n\nText.\n\n### Not listed\n\n## The next step: agents *with* their own inbox\n",
    );
    expect(headings).toEqual([
      { id: "a-meeting-every-night", text: "A meeting every night" },
      { id: "the-next-step-agents-with-their-own-inbox", text: "The next step: agents with their own inbox" },
    ]);
    expect(html).toContain('<h2 id="a-meeting-every-night">A meeting every night</h2>');
    expect(html).toContain("<h3>Not listed</h3>");
  });

  it("numbers repeated and reserved ids, and falls back to section", async () => {
    const { headings } = await renderPostBody(
      "## Notes\n\n## Notes\n\n## Main\n\n## On this page\n\n## ???\n\n## ¿?\n",
    );
    expect(headings.map((h) => h.id)).toEqual(["notes", "notes-2", "main-2", "on-this-page-2", "section", "section-2"]);
  });

  it("makes ids from accented text without the accents", () => {
    expect(headingSlug("Café crème")).toBe("cafe-creme");
    expect(headingSlug("  --  ")).toBe("section");
  });

  it("still removes ids an author writes, and leaves the footnote section out of the list", async () => {
    const { html, headings } = await renderPostBody(
      "## Body heading\n\n[Link](#x) and a note[^1].\n\n[^1]: The note.\n\n![x](javascript:alert(1))\n",
    );
    expect(headings).toEqual([{ id: "body-heading", text: "Body heading" }]);
    const ids = [...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
    expect(ids.filter((id) => !id.startsWith("user-content-"))).toEqual(["body-heading", "footnote-label"]);
  });

  it("never reuses a footnote id prefix", async () => {
    const { headings } = await renderPostBody("## user content fn 1\n");
    expect(headings[0].id).toBe("h-user-content-fn-1");
  });
});
