// 3D code only where it is wanted (PRD-0002, ticket #97). Runs on both builds. The viewer's code is one chunk of
// out/_next/static/chunks/ (the one that holds three.js); it must be requested only after a reader presses "View in 3D",
// never by a page's HTML or while any page loads, and it must stay inside the size budget.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { VIEWER_CHUNK_MAX_BYTES, VIEWER_CHUNK_MAX_GZIP_BYTES } from "./model-budget";

const OUT = join(process.cwd(), "out");
const CHUNKS = join(OUT, "_next", "static", "chunks");

/** The chunk files that contain three.js (its renderer class), by file name. */
function viewerChunks(): { name: string; bytes: number; gzip: number }[] {
  return readdirSync(CHUNKS)
    .filter((name) => name.endsWith(".js"))
    .flatMap((name) => {
      const data = readFileSync(join(CHUNKS, name));
      // Two names that only the viewer chunk holds, so a rename by the minifier or another chunk cannot fool the check.
      return data.includes("WebGLRenderer") && data.includes("GLTFLoader")
        ? [{ name, bytes: data.length, gzip: gzipSync(data).length }]
        : [];
    });
}

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) {
      return e.name === "_next" ? [] : htmlFiles(join(dir, e.name));
    }
    return e.name.endsWith(".html") ? [join(dir, e.name)] : [];
  });
}

/** The URL path of each page in out/. */
const pagePaths = () =>
  htmlFiles(OUT)
    .map((file) => relative(OUT, file).split(sep).join("/"))
    .filter((rel) => rel !== "404.html")
    .map((rel) => `/${rel.replace(/index\.html$/, "")}`);

test("the viewer has exactly one chunk, and it is inside the size budget", () => {
  const chunks = viewerChunks();
  expect(chunks).toHaveLength(1);
  expect(chunks[0].bytes).toBeLessThanOrEqual(VIEWER_CHUNK_MAX_BYTES);
  expect(chunks[0].gzip).toBeLessThanOrEqual(VIEWER_CHUNK_MAX_GZIP_BYTES);
});

test("no page's HTML refers to the viewer chunk", () => {
  const [chunk] = viewerChunks();
  expect(chunk).toBeDefined();
  for (const file of htmlFiles(OUT)) {
    expect(readFileSync(file, "utf8"), relative(OUT, file)).not.toContain(chunk.name);
  }
});

test("loading any page requests no viewer code", async ({ page }) => {
  const [chunk] = viewerChunks();
  const requested: string[] = [];
  page.on("request", (request) => requested.push(request.url()));
  const paths = pagePaths();
  expect(paths.length).toBeGreaterThan(5);
  for (const path of paths) {
    await page.goto(path, { waitUntil: "networkidle" });
  }
  expect(requested.filter((url) => url.includes(chunk.name))).toEqual([]);
});
