import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import { imageSize } from "image-size";
import rehypeSanitize, { defaultSchema, type Options } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { createHighlighter } from "shiki";
import { createCssVariablesTheme } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { unified } from "unified";
import { MODEL_MAX_BYTES, findGlbMetadata, findWebpMetadata, parseGlb } from "../../scripts/model-files.mjs";
import { NEW_TAB_NOTE } from "../external-links";
import { SITE_ORIGIN } from "../site";

type MdNode = { type: string; children?: MdNode[]; position?: { start: { line: number } } };

// Build time only: nothing in here is imported by a client component, so none of it ships to the browser.
const parser = unified().use(remarkParse).use(remarkGfm);

/** Lines (1-based, within `markdown`) where the Markdown has raw HTML, block or inline. */
export function findRawHtml(markdown: string): number[] {
  const lines: number[] = [];
  const walk = (node: MdNode) => {
    if (node.type === "html" && node.position) {
      lines.push(node.position.start.line);
    }
    node.children?.forEach(walk);
  };
  walk(parser.parse(markdown) as MdNode);
  return lines;
}

// Second guard behind the build failure above: remark-rehype drops raw HTML (allowDangerousHtml stays off) and
// rehype-sanitize (the GitHub schema) removes anything unsafe, such as javascript: links.
// Footnote ids and their `#` links get the `user-content-` prefix once, from remark-rehype (its default clobberPrefix).
// rehype-sanitize would prefix ids a second time and leave the hrefs alone, which breaks every footnote link, so its
// own clobbering is switched off. The ids are then limited by an allow-list instead: the prefixed footnote ids
// (`user-content-fn-*`, `user-content-fnref-*`) and `footnote-label`, the one unprefixed id (the footnote heading that
// aria-describedby points at). Any other id is removed, so a post can never set one that the page's own scripts
// and styles use (`theme`, `__next`, `main`).
export const ALLOWED_ID = /^(?:user-content-fn-.+|user-content-fnref-.+|footnote-label)$/;
const attributes = defaultSchema.attributes ?? {};
export const schema: Options = {
  ...defaultSchema,
  clobber: [],
  attributes: {
    ...attributes,
    "*": [...(attributes["*"] ?? []).filter((a) => (Array.isArray(a) ? a[0] : a) !== "id"), ["id", ALLOWED_ID]],
  },
};

// Code highlighting (ticket #16): Shiki at build time, after rehype-sanitize. Sanitizing first means the post content is
// sanitized exactly as before, and Shiki's own markup (spans, a style attribute) is not stripped. Shiki replaces each
// <pre> with its own element tree, built from the code text only: the only attributes it writes are `class`, `style`
// (var(--shiki-*) references, never a colour value) and `tabindex`, so nothing an author writes (language, meta string,
// code text) can become an id, an event handler or a class. Nothing runs in the browser.
export const HIGHLIGHT_LANGUAGES = [
  "ts",
  "tsx",
  "js",
  "jsx",
  "json",
  "bash",
  "shell",
  "yaml",
  "md",
  "css",
  "html",
  "diff",
  "csharp",
];

// Every colour comes from the variables in design-language/tokens.css, so the theme switch needs nothing extra.
const CODE_THEME = createCssVariablesTheme({ name: "css-variables", variablePrefix: "--shiki-", fontStyle: true });

type HastNode = {
  type?: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  position?: { start: { line: number } };
};

// Pictures in posts (ticket #41). A step after rehype-sanitize, like Shiki, so sanitizing is unchanged. A post names a
// picture by file name only, `![alt text](diagram.svg "Caption")`; the file lives in the post's image folder
// (public/blog/<slug>/) and the page serves it as /blog/<slug>/<file>. The step turns the sanitized <img> into a
// <figure> with the file's real size on the <img> (width and height), so the page reserves the space before the file
// loads. Anything else fails the build with the line: a remote URL, a path, a data URL, a missing file, another format,
// empty alt text, or a picture that is not alone in its paragraph. Without an image context (the /design/ sample)
// pictures are dropped.
export const IMAGE_FORMATS = ["svg", "png", "jpg", "jpeg", "webp"] as const;
const IMAGE_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

// 3D models in posts (PRD-0002, ticket #95). A model is named like a picture, `![alt text](model.glb "Caption")`, and
// follows the same rules (own paragraph, top level, alt text, a file name only, an exact name in the post's folder). It
// needs a still picture beside it with the same name and a `.webp` extension (`model.glb` and `model.webp`): the page
// shows that picture, and the figure carries the model's address in `data-model` for the viewer. The build also checks model and still-picture metadata.
export const MODEL_FORMAT = "glb";
export const MODEL_STILL_FORMAT = "webp";
export { MODEL_MAX_BYTES };
const isModelFile = (src: string) => /\.glb$/i.test(src);

/** Where a post's pictures are: `dir` is read from disk, `label` is shown in messages, `slug` gives the URL. */
export type ImageContext = { slug: string; dir: string; label: string };

/** A picture that cannot be built; `line` is the 1-based line in the Markdown. */
export class ImageError extends Error {
  constructor(
    readonly line: number,
    message: string,
  ) {
    super(message);
    this.name = "ImageError";
  }
}

const isElement = (node: HastNode, tag: string) => node.type === "element" && node.tagName === tag;

/** The size of a picture file in the post's folder: an exact name match, a readable size. */
function pictureSize(
  file: string,
  ctx: ImageContext,
  line: number,
  noun: string,
  modelStill = false,
): { width: number; height: number } {
  // An exact name match, so a name that works on Windows (case-insensitive) cannot 404 on the host (case-sensitive).
  if (!existsSync(ctx.dir) || !readdirSync(ctx.dir).includes(file)) {
    throw new ImageError(line, `the ${noun} "${file}" is not in ${ctx.label}`);
  }
  try {
    const data = readFileSync(join(ctx.dir, file));
    const { width: w, height: h, orientation, type } = imageSize(data);
    if (modelStill && type !== "webp") {
      throw new ImageError(line, `the still picture "${file}" must be exported as WebP without metadata`);
    }
    const blocks = modelStill ? findWebpMetadata(data) : [];
    if (blocks.length) {
      throw new ImageError(
        line,
        `the still picture "${file}" has ${blocks.join(" and ")} metadata; export it again without metadata`,
      );
    }
    // A JPEG whose EXIF orientation is 5-8 is shown turned a quarter: the box is the other way round.
    const [width, height] = orientation !== undefined && orientation >= 5 ? [h, w] : [w, h];
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
      throw new Error("no size");
    }
    return { width, height };
  } catch (error) {
    if (error instanceof ImageError) {
      throw error;
    }
    throw new ImageError(line, `the size of the ${noun} "${file}" cannot be read (is the file valid?)`);
  }
}

/** Checks the 12-byte header and the size of a `.glb` file in the post's folder. */
function checkModelFile(file: string, ctx: ImageContext, line: number) {
  if (!existsSync(ctx.dir) || !readdirSync(ctx.dir).includes(file)) {
    throw new ImageError(line, `the model "${file}" is not in ${ctx.label}`);
  }
  const path = join(ctx.dir, file);
  const invalid = () => new ImageError(line, `the model "${file}" is not a valid .glb file (version 2)`);
  let bytes: number;
  try {
    const info = statSync(path);
    if (!info.isFile()) {
      throw invalid();
    }
    bytes = info.size;
  } catch {
    throw invalid();
  }
  if (bytes > MODEL_MAX_BYTES) {
    throw new ImageError(
      line,
      `the model "${file}" is ${bytes} bytes; a model may be at most ${MODEL_MAX_BYTES / 1024 / 1024} MiB`,
    );
  }
  let fields;
  try {
    fields = findGlbMetadata(parseGlb(readFileSync(path)).json);
  } catch {
    throw invalid();
  }
  if (fields.length) {
    const list = fields.map(({ field, what }) => `${field} ${what}`).join("; ");
    throw new ImageError(
      line,
      `the model "${file}" has metadata that must not be published: ${list}. Clean the source outside public/ with npm run glb:clean -- <authoring-folder>/${file}, then copy the cleaned model into ${ctx.label}`,
    );
  }
}

function figureFor(img: HastNode, ctx: ImageContext): HastNode {
  const line = img.position?.start.line ?? 1;
  const { alt, src, title } = img.properties ?? {};
  const model = typeof src === "string" && isModelFile(src);
  const noun = model ? "model" : "picture";
  if (typeof alt !== "string" || alt.trim() === "") {
    throw new ImageError(line, `a ${noun} needs alt text: ![what the ${noun} shows](file.${model ? "glb" : "svg"})`);
  }
  if (typeof src !== "string" || src === "") {
    throw new ImageError(line, `a picture must be the name of a file in ${ctx.label}, not a URL or a data URL`);
  }
  if (!IMAGE_FILE_NAME.test(src)) {
    throw new ImageError(line, `the ${noun} "${src}" must be only a file name in ${ctx.label}, not a URL or a path`);
  }
  const extension = extname(src).slice(1).toLowerCase();
  if (extension === "gltf") {
    throw new ImageError(line, `the model "${src}" must be a .${MODEL_FORMAT} file; .gltf is not accepted`);
  }
  if (!model && !(IMAGE_FORMATS as readonly string[]).includes(extension)) {
    throw new ImageError(line, `the picture "${src}" must be ${IMAGE_FORMATS.join(", ")}`);
  }
  // A model shows its still picture: the same name with the .webp extension.
  let shown = src;
  if (model) {
    checkModelFile(src, ctx, line);
    shown = `${src.slice(0, -(MODEL_FORMAT.length + 1))}.${MODEL_STILL_FORMAT}`;
    if (!existsSync(ctx.dir) || !readdirSync(ctx.dir).includes(shown)) {
      throw new ImageError(line, `the model "${src}" needs a still picture "${shown}" in ${ctx.label}`);
    }
  }
  const size = pictureSize(shown, ctx, line, model ? `model "${src}"'s still picture` : "picture", model);
  const caption = typeof title === "string" ? title.trim() : "";
  const plate: HastNode = {
    type: "element",
    tagName: "div",
    properties: {},
    children: [
      {
        type: "element",
        tagName: "img",
        properties: {
          src: `/blog/${ctx.slug}/${shown}`,
          alt,
          width: size.width,
          height: size.height,
          loading: "lazy",
          decoding: "async",
        },
        children: [],
      },
    ],
  };
  const figcaption: HastNode[] = caption
    ? [{ type: "element", tagName: "figcaption", properties: {}, children: [{ type: "text", value: caption }] }]
    : [];
  return {
    type: "element",
    tagName: "figure",
    properties: model ? { dataModel: `/blog/${ctx.slug}/${src}` } : {},
    children: [plate, ...figcaption],
  };
}

const nounOf = (img: HastNode) =>
  typeof img.properties?.src === "string" && isModelFile(img.properties.src) ? "model" : "picture";

// Sanitizing removes unsupported URL schemes. Diagnose model URLs while their source is still available.
const rejectModelUrls = () => (tree: object, file: { data: object }) => {
  const ctx = (file.data as { images?: ImageContext }).images;
  if (!ctx) {
    return;
  }
  const walk = (node: HastNode) => {
    const src = node.properties?.src;
    if (
      isElement(node, "img") &&
      typeof src === "string" &&
      /^[a-z][a-z0-9+.-]*:/i.test(src) &&
      (isModelFile(src) || /^data:model\/gltf(?:-binary|\+json)[;,]/i.test(src))
    ) {
      throw new ImageError(
        node.position?.start.line ?? 1,
        `a model must be the name of a file in ${ctx.label}, not a URL or a data URL`,
      );
    }
    node.children?.forEach(walk);
  };
  walk(tree as HastNode);
};

const rehypePictures = () => (tree: object, file: { data: object }) => {
  const ctx = (file.data as { images?: ImageContext }).images;
  const walk = (node: HastNode, top: boolean) => {
    const children = node.children;
    if (!children) {
      return;
    }
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const content = isElement(child, "p") ? child.children?.filter((c) => c.type !== "text" || c.value?.trim()) : [];
      const alone = content?.length === 1 && isElement(content[0], "img") ? content[0] : undefined;
      if (alone) {
        if (ctx && !top) {
          throw new ImageError(
            alone.position?.start.line ?? 1,
            `a ${nounOf(alone)} must stand at the top level, not in a list or a quote`,
          );
        }
        if (ctx) {
          children[i] = figureFor(alone, ctx);
        } else {
          children.splice(i--, 1);
        }
      } else if (isElement(child, "img")) {
        if (!ctx) {
          children.splice(i--, 1);
          continue;
        }
        throw new ImageError(
          child.position?.start.line ?? 1,
          `a ${nounOf(child)} must stand alone in its own paragraph`,
        );
      } else {
        walk(child, false);
      }
    }
  };
  walk(tree as HastNode, true);
};

// Links to other sites (ticket #44). A step after rehype-sanitize, so the sanitize rules still strip whatever an author
// writes by hand (a raw `target` never gets here). Every `a` with an absolute http(s) href to another origin opens in a
// new tab and says so in its accessible name, the same markup as the ExternalLink component. Same-origin and relative
// links are left alone.
function isExternalHref(href: unknown): boolean {
  if (typeof href !== "string" || !/^https?:\/\//i.test(href)) {
    return false;
  }
  try {
    return new URL(href).origin !== SITE_ORIGIN;
  } catch {
    return false;
  }
}

const rehypeExternalLinks = () => (tree: object) => {
  const walk = (node: HastNode) => {
    if (isElement(node, "a") && isExternalHref(node.properties?.href)) {
      node.properties = { ...node.properties, target: "_blank", rel: ["noopener", "noreferrer"] };
      node.children = [
        ...(node.children ?? []),
        {
          type: "element",
          tagName: "span",
          properties: { className: ["visually-hidden"] },
          children: [{ type: "text", value: NEW_TAB_NOTE }],
        },
      ];
      return;
    }
    node.children?.forEach(walk);
  };
  walk(tree as HastNode);
};

/** A level-2 heading of a post: its id (the link target) and its text, for the post page's "On this page" list. */
export type Heading = { id: string; text: string };

// Ids the site's own pages use, and the footnote ids: a heading never takes one of these, it is numbered instead.
const RESERVED_IDS = new Set(["main", "theme", "__next", "latest-posts", "footnote-label", "on-this-page"]);

/** A heading id from its text: lowercase letters and digits joined by "-"; "section" when nothing is left. */
export function headingSlug(text: string): string {
  const slug = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

const textOf = (node: HastNode): string =>
  node.type === "text" ? (node.value ?? "") : (node.children ?? []).map(textOf).join("");

// Heading anchors (ticket #120). A step after rehype-sanitize, like pictures, so sanitizing is unchanged and ids an
// author writes are still removed. Every level-2 heading without an id gets one made from its text; a repeated (or
// reserved) id is numbered `-2`, `-3`. The footnote section's heading keeps its own id and is not listed. The headings
// are collected in the file's data for the post page's "On this page" list.
const rehypeHeadingIds = () => (tree: object, file: { data: object }) => {
  const used = new Set(RESERVED_IDS);
  const headings: Heading[] = [];
  const walk = (node: HastNode) => {
    if (isElement(node, "h2") && node.properties?.id === undefined) {
      const text = textOf(node).trim();
      // Footnote ids start with `user-content-`; a heading never does.
      const slug = headingSlug(text);
      const base = slug.startsWith("user-content-") ? `h-${slug}` : slug;
      let id = base;
      for (let n = 2; used.has(id); n++) {
        id = `${base}-${n}`;
      }
      used.add(id);
      node.properties = { ...node.properties, id };
      headings.push({ id, text });
      return;
    }
    node.children?.forEach(walk);
  };
  walk(tree as HastNode);
  (file.data as { headings?: Heading[] }).headings = headings;
};

type Processor = {
  process(input: { value: string; data: { images?: ImageContext } }): Promise<{ toString(): string; data: object }>;
};
let processor: Promise<Processor> | undefined;

async function buildProcessor(): Promise<Processor> {
  const highlighter = await createHighlighter({
    themes: [CODE_THEME],
    langs: HIGHLIGHT_LANGUAGES,
    engine: createJavaScriptRegexEngine(),
  });
  const loaded = new Set(highlighter.getLoadedLanguages());

  // The sanitize schema keeps `language-*` classes on code. Before Shiki reads them, drop any that name a language that
  // is not loaded (this also keeps Shiki's special languages, such as ansi, out), so that block, and a block with no
  // language, falls to the default plain text below.
  const dropUnknownLanguages = () => (tree: object) => {
    const walk = (node: HastNode) => {
      const classes = node.properties?.className;
      if (node.tagName === "code" && Array.isArray(classes)) {
        const lang = classes.find((c) => typeof c === "string" && c.startsWith("language-"));
        if (typeof lang === "string" && !loaded.has(lang.slice("language-".length))) {
          delete node.properties?.className;
        }
      }
      node.children?.forEach(walk);
    };
    walk(tree as HastNode);
  };

  return unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rejectModelUrls)
    .use(rehypeSanitize, schema)
    .use(rehypeExternalLinks)
    .use(rehypePictures)
    .use(rehypeHeadingIds)
    .use(dropUnknownLanguages)
    .use(rehypeShikiFromHighlighter, highlighter, {
      theme: "css-variables",
      defaultLanguage: "text",
      fallbackLanguage: "text",
    })
    .use(rehypeStringify);
}

/**
 * Markdown to sanitized, highlighted HTML. Never outputs raw HTML from the source or a javascript: link. `images` says
 * where the post's pictures are; without it pictures are dropped. Throws ImageError for a picture that cannot be built.
 */
export async function renderMarkdown(markdown: string, images?: ImageContext): Promise<string> {
  return (await renderPostBody(markdown, images)).html;
}

/** Like renderMarkdown, and also the post's level-2 headings (id and text), in order. */
export async function renderPostBody(
  markdown: string,
  images?: ImageContext,
): Promise<{ html: string; headings: Heading[] }> {
  processor ??= buildProcessor();
  const file = await (await processor).process({ value: markdown, data: { images } });
  return { html: String(file), headings: (file.data as { headings?: Heading[] }).headings ?? [] };
}
