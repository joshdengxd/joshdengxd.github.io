import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ImageError, MODEL_MAX_BYTES, renderMarkdown, type ImageContext } from "@/lib/posts/markdown";
import { buildGlb, WEBP } from "./glb";

let root: string;
let ctx: ImageContext;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "post-models-"));
  const dir = join(root, "public", "blog", "my-post");
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(dir, "folder.glb"));
  const glb = buildGlb();
  writeFileSync(join(dir, "teapot.glb"), glb);
  writeFileSync(join(dir, "teapot.webp"), WEBP);
  writeFileSync(join(dir, "no-still.glb"), glb);
  writeFileSync(join(dir, "corrupt-still.glb"), glb);
  writeFileSync(join(dir, "corrupt-still.webp"), "unreadable picture");
  writeFileSync(join(dir, "Mixed.GLB"), glb);
  writeFileSync(join(dir, "Mixed.webp"), WEBP);
  writeFileSync(join(dir, "teapot.gltf"), "{}");
  writeFileSync(join(dir, "text.glb"), "this is not a model at all");
  const wrongVersion = Buffer.from(glb);
  wrongVersion.writeUInt32LE(1, 4);
  writeFileSync(join(dir, "old.glb"), wrongVersion);
  writeFileSync(join(dir, "old.webp"), WEBP);
  const wrongLength = Buffer.from(glb);
  wrongLength.writeUInt32LE(glb.length + 4, 8);
  writeFileSync(join(dir, "short.glb"), wrongLength);
  writeFileSync(join(dir, "short.webp"), WEBP);
  const big = Buffer.alloc(MODEL_MAX_BYTES + 4);
  glb.copy(big);
  big.writeUInt32LE(big.length, 8);
  writeFileSync(join(dir, "big.glb"), big);
  writeFileSync(join(dir, "big.webp"), WEBP);
  const limit = Buffer.alloc(MODEL_MAX_BYTES, 0x20);
  glb.copy(limit);
  limit.writeUInt32LE(limit.length, 8);
  limit.writeUInt32LE(limit.length - 20, 12); // whitespace padding inside the JSON chunk
  writeFileSync(join(dir, "limit.glb"), limit);
  writeFileSync(join(dir, "limit.webp"), WEBP);
  ctx = { slug: "my-post", dir, label: "public/blog/my-post/" };
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const render = (markdown: string) => renderMarkdown(markdown, ctx);
const failure = async (markdown: string) => {
  try {
    await render(markdown);
  } catch (error) {
    return error as ImageError;
  }
  throw new Error("expected the model to fail");
};

describe("3D models in posts", () => {
  it("turns a model into a figure with its address, its still picture and the caption", async () => {
    const html = await render('![A teapot](teapot.glb "Figure 1: a teapot")');
    expect(html).toBe(
      '<figure data-model="/blog/my-post/teapot.glb"><div><img src="/blog/my-post/teapot.webp" alt="A teapot" width="1" height="1" loading="lazy" decoding="async"></div><figcaption>Figure 1: a teapot</figcaption></figure>',
    );
  });

  it("leaves the caption out when there is none", async () => {
    const html = await render("![A teapot](teapot.glb)");
    expect(html).toContain('<figure data-model="/blog/my-post/teapot.glb">');
    expect(html).not.toContain("figcaption");
  });

  it("makes one figure per model, also when the same file appears twice", async () => {
    const html = await render("![First](teapot.glb)\n\n![Second](teapot.glb)\n\n![A picture](teapot.webp)");
    expect(html.match(/<figure/g)).toHaveLength(3);
    expect(html.match(/data-model=/g)).toHaveLength(2);
  });

  it("accepts a file exactly 5 MiB big and an upper-case extension", async () => {
    expect(await render("![At the limit](limit.glb)")).toContain('data-model="/blog/my-post/limit.glb"');
    expect(await render("![Mixed case](Mixed.GLB)")).toContain('src="/blog/my-post/Mixed.webp"');
  });

  it("leaves pictures as they were", async () => {
    const html = await render("![A still](teapot.webp)");
    expect(html).toBe(
      '<figure><div><img src="/blog/my-post/teapot.webp" alt="A still" width="1" height="1" loading="lazy" decoding="async"></div></figure>',
    );
  });

  it("drops a model when there is no image context, as it does a picture", async () => {
    expect(await renderMarkdown("![A teapot](teapot.glb)")).toBe("");
  });

  describe("fails the build with the line and a clear message", () => {
    it.each([
      ["missing alt text", "text\n\n![](teapot.glb)", 3, /a model needs alt text/],
      [
        "a remote URL",
        "![A teapot](https://example.com/teapot.glb)",
        1,
        /a model must be the name of a file.*not a URL or a data URL/,
      ],
      [
        "a data URL",
        "![A teapot](data:model/gltf-binary;base64,AAAA)",
        1,
        /a model must be the name of a file in public\/blog\/my-post\/, not a URL or a data URL/,
      ],
      ["a path", "![A teapot](../teapot.glb)", 1, /only a file name.*not a URL or a path/],
      ["a .gltf file", "![A teapot](teapot.gltf)", 1, /must be a \.glb file; \.gltf is not accepted/],
      [
        "a model that is not in the folder",
        "![A teapot](missing.glb)",
        1,
        /the model "missing.glb" is not in public\/blog\/my-post\//,
      ],
      ["a model with a different letter case", "![A teapot](TEAPOT.glb)", 1, /the model "TEAPOT.glb" is not in/],
      [
        "a missing still picture",
        "![A teapot](no-still.glb)",
        1,
        /needs a still picture "no-still.webp" in public\/blog\/my-post\//,
      ],
      [
        "a corrupt still picture",
        "![A teapot](corrupt-still.glb)",
        1,
        /the size of the model "corrupt-still\.glb"'s still picture "corrupt-still\.webp" cannot be read/,
      ],
      [
        "a file over 5 MiB",
        "![A big one](big.glb)",
        1,
        /the model "big.glb" is 5242884 bytes; a model may be at most 5 MiB/,
      ],
      ["a directory named .glb", "![Directory](folder.glb)", 1, /the model "folder.glb" is not a valid \.glb file/],
      ["a file that is not a .glb", "![Not a model](text.glb)", 1, /the model "text.glb" is not a valid \.glb file/],
      ["a .glb of another version", "![Old](old.glb)", 1, /the model "old.glb" is not a valid \.glb file/],
      ["a .glb with the wrong length", "![Short](short.glb)", 1, /the model "short.glb" is not a valid \.glb file/],
      [
        "a model inside a sentence",
        "See ![A teapot](teapot.glb) here",
        1,
        /a model must stand alone in its own paragraph/,
      ],
      ["a model in a tight list item", "- ![A teapot](teapot.glb)", 1, /a model must stand alone in its own paragraph/],
      [
        "a model in a loose list item",
        "- item\n\n  ![A teapot](teapot.glb)",
        3,
        /a model must stand at the top level, not in a list or a quote/,
      ],
      [
        "a model in a quote",
        "> ![A teapot](teapot.glb)",
        1,
        /a model must stand at the top level, not in a list or a quote/,
      ],
    ])("%s", async (_name, markdown, line, message) => {
      const error = await failure(markdown);
      expect(error).toBeInstanceOf(ImageError);
      expect(error.line).toBe(line);
      expect(error.message).toMatch(message);
    });
  });
});
