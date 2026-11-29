# Blog engine (ticket #6)

Read when you add a post or touch `lib/posts/`, `app/blog/` or `app/sitemap.ts`.

## Add a post
One file: `content/posts/<slug>.md`. The file name is the slug (`^[a-z0-9]+(-[a-z0-9]+)*$`, not `tags`). Front matter, all four keys required, no others:
```
---
title: Plain title (1-120 characters)
date: 2026-11-15T18:00:00Z
tags: [agents, learning]
summary: One or two sentences (1-300 characters).
---
```
- `date` is a full UTC timestamp ending in `Z`. A date alone or an offset fails the build.
- `tags` is 1-5 slugs; each gets a page at `/blog/tags/<tag>/`.
- Raw HTML in the body fails the build (message: file, `body`, line). Use Markdown only. Fenced code blocks are highlighted at build time (see Code highlighting).
- A bad file fails `npm run build` with `content/posts/<file>.md: <field>: <message>`.

## Pipeline and pages
- `lib/posts/`: `loader.ts` (split `---`, `yaml`, `zod` strict schema in `schema.ts`, duplicate slugs, sorting, tags), `markdown.ts` (unified: remark-parse, remark-gfm, remark-rehype, rehype-sanitize, Shiki, rehype-stringify; build time only), `dates.ts`.
- `/blog/`, `/blog/<slug>/`, `/blog/tags/<tag>/`, `/sitemap.xml` (every public route, see `pages.md`; the blog part is `/blog/`, posts, tag pages). Blog page metadata comes from `pageMetadata` through `blogMetadata`. Home does not list posts (removed in #45); readers reach the blog through the navigation.
- Static export refuses a dynamic route with no pages, so with no posts or tags each dynamic route generates one hidden page, `_none`: the 404 content with `noindex`, never linked, never in the sitemap.
- Dates: HTML has `<time datetime=UTC>` with the UTC date; a client component swaps it for the reader's locale and zone after hydration.

## Code highlighting (ticket #16)
- Shiki 4 at build time through `@shikijs/rehype/core`, after `rehype-sanitize`: post content is sanitized exactly as before, then Shiki replaces each `<pre>` with its own markup. Nothing is loaded or run in the browser.
- Languages (`HIGHLIGHT_LANGUAGES` in `markdown.ts`): ts, tsx, js, jsx, json, bash, shell, yaml, md, css, html, diff, csharp (Shiki's aliases such as `sh`, `yml`, `cs` work too). Another language, no language, or Shiki's special languages (`ansi`) give plain code, no build error.
- Colours: Shiki's CSS-variables theme. The HTML only holds `var(--shiki-*)` references; the values are in `design-language/tokens.css` for both themes (roles in `design-language/README.md`, ratios on `/design/`). Change a colour there, and `tests/unit/tokens.test.ts` re-checks the 4.5:1 contrast.
- Layout: text keeps the reading measure; a code block may use the full width of the page column (long lines scroll inside it). The taste inspector's off-centre check needs boxes at the right margin on the post page at 768 px, and the wider block gives it that.
- The regex engine is Shiki's JavaScript one (no WebAssembly file, works in Vitest and the Next build).
- Why author text cannot leak: the Shiki output is built from the code text only. Its attributes are `class` (`shiki css-variables`, `line`), `style` (`var(--shiki-*)`) and `tabindex`; a `language-*` class the author wrote is dropped before Shiki reads it when that language is not loaded, and Shiki drops the element anyway. `tests/unit/posts-markdown.test.ts` has the check, including footnote ids (they are still the only ids).

## Images in posts (ticket #41)
- Put the file in `public/blog/<slug>/` (the post's slug) and write `![alt text](diagram.svg "Caption")` in the post: the file name only. The page serves it as `/blog/<slug>/diagram.svg`. Formats: `.svg`, `.png`, `.jpg`, `.jpeg`, `.webp` (no GIF or video; motion is ticket #10). The caption (the Markdown title string) is optional.
- The picture must stand alone in its own paragraph at the top level (not in a sentence, link, list, quote or table). Alt text is required. The caption is plain text: Markdown or HTML in it shows literally. The file name must match exactly, including case (a mismatch would 404 on the host).
- Each of these fails `npm run build` with `content/posts/<file>.md: body: line N: <message>`: empty alt text, a remote URL, a path (`/` or `..`), a data URL, a file that is not in the post's folder, another format, a file whose size cannot be read, a picture that is not alone in its paragraph or is inside a list or quote.
- Output: `<figure><div><img ...></div><figcaption>...</figcaption></figure>`. `lib/posts/markdown.ts` (`rehypePictures`) writes it after `rehype-sanitize`, so sanitizing is unchanged and raw HTML is still refused. The `<img>` gets the file's real `width` and `height` (read with `image-size`; an SVG needs a `viewBox` or width and height), `loading="lazy"` and `decoding="async"`; CSS makes it `max-width: 100%; height: auto`, so the space is reserved from the aspect ratio and nothing shifts when the file loads.
- Look: the `<div>` is a plate in `--color-plate` (`#efeeea` in both themes, tokens.css), so a light diagram stays readable on the dark theme. The caption is muted text under it.
- Without an image folder (`renderMarkdown(markdown)` with no second argument, as the `/design/` sample does) pictures are dropped.
- Fixture: the fixture post ends with a picture; its file is `tests/fixtures/post-images/blog-engine-fixture/diagram.svg`, never in `public/`. `scripts/build-fixture.mjs` copies that folder into `out/blog/` after the build, and `check:fixture` fails if a fixture slug is in any path under `out/`.

## 3D models in posts (PRD-0002, ticket #95)
- Put `model.glb` and its still picture `model.webp` (the same name, `.webp`) in `public/blog/<slug>/` and write `![alt text](model.glb "Caption")` in the post. The still picture is required: the page shows it, and the figure carries the model's address for the viewer (ticket #96).
- Same rules as pictures: its own paragraph at the top level, alt text required, a file name only, an exact name in the post's folder. Only `.glb` (version 2); `.gltf` is refused. At most 5 MiB per file. The build checks the 12-byte header (magic `glTF`, version 2, declared length equal to the file size) and the file size, then reads the JSON part for the privacy rule below.
- Several models per post are allowed, also the same file twice; each reference is its own figure.
- Output: `<figure data-model="/blog/<slug>/model.glb"><div><img src="/blog/<slug>/model.webp" ...></div><figcaption>...</figcaption></figure>`. The still picture's real size is on the `<img>`. No button and no script here: the viewer adds its own.
- Each failure is an `ImageError` and fails `npm run build` with `content/posts/<file>.md: body: line N: <message>`: no alt text, a remote or data URL, a path, `.gltf`, a model or still picture that is not in the folder (or differs in letter case), a file over 5 MiB, a file that is not a valid `.glb`, a model that is not alone in its paragraph or is in a list or quote. Without an image folder (`/design/` sample) models are dropped like pictures.
- Fixture: `tests/fixtures/post-images/blog-engine-fixture/teapot.glb` and `teapot.webp`, made by `node scripts/make-teapot-fixture.mjs` (a procedural teapot; run it once by hand, the results are committed). The fixture post has two model figures that use them. They never live in `public/`.

## 3D viewer (PRD-0002, ticket #96)
- A post page with a `figure[data-model]` renders through the client wrapper `app/blog/_components/post-body.tsx` (every other post renders as before). After load it adds an overlay to each figure's plate: a "View in 3D" button over the still picture, and a help slot under the plate. Both are out of the flow, so the plate never changes size.
- Pressing the button loads `model-viewer.ts` by a dynamic import: all three.js code (bundled, version pinned in `package.json`, nothing from a CDN) is in that lazy chunk, so no page loads it before a press. One viewer runs at a time; starting another stops the first.
- Controls: drag rotates; the wheel zooms only while the viewer has focus, so scrolling the page over it still works; touch: one finger rotates, two zoom; keys: arrows rotate, plus and minus zoom, Home resets, Escape (or the "Show picture" button) stops it and puts the still picture back; focus goes back to the start button, unless another viewer has started meanwhile or the reader has moved focus elsewhere. The key help is written under the plate.
- Look: the canvas is transparent over the plate (light in both themes); lighting is three.js's procedural room environment (no file) and one directional light. Slow automatic rotation (one turn a minute, timed by the clock, not the frame rate) only without `prefers-reduced-motion`, until the first interaction; there is no inertia after a drag. Rendering pauses while the viewer is off screen or the tab is hidden.
- While the model loads, a "Show picture" button cancels it. The viewer creates its WebGL context only after the model has loaded, and checks for WebGL before it fetches the model. On a touch screen a finger on the viewer rotates it and does not scroll the page; "Show picture" or a touch outside the viewer scrolls again.
- Failure (no WebGL, model cannot load): the still picture stays, the note "The 3D model could not be shown." appears, and the button works again. Models with meshopt compression load; Draco is not supported.
- Without JavaScript there is no button, only the still picture.

## Model privacy, size budget and tests (PRD-0002, ticket #97)
- **Privacy rule.** The build reads the JSON part of each `.glb` and fails when it finds: a non-empty `asset.generator` or `asset.copyright`; `extras` anywhere; a `uri` on a buffer or image; or a `name` that looks like a file name or path (a slash or backslash, which also catches Windows drive paths and `/Users/` or `/home/` paths, or a known file extension such as `.png` or `.blend`). Ordinary names such as `Teapot` pass. The XMP extension (`KHR_xmp_json_ld`, in `extensionsUsed` or `extensions`) counts too. Only these fields are checked: other free text in a model (for example in extension data) is not. A `.webp` still picture with an EXIF or XMP block also fails (a colour profile is fine). The messages name the field and, for a model, the command below. The code is `scripts/model-files.mjs`, used by the build, the tests and the command.
- **Clean a model before you commit it:** `npm run glb:clean -- public/blog/<slug>/model.glb`. It rewrites only that file, in place, removing the fields above and keeping the file a valid `.glb`. A `uri` cannot be removed without breaking the model: export it again with everything inside the `.glb`. Blender and similar tools write the generator on every export, so run it each time. It does not look inside embedded textures; export those without metadata.
- **Size budget.** The viewer's code is one lazily loaded chunk (the file in `out/_next/static/chunks/` that holds three.js). Measured when the viewer was added: 676,166 bytes, 166,815 gzipped. The limits are those plus about 20 percent: 810,000 and 200,000 bytes, in `tests/e2e/model-budget.ts`; `tests/e2e/model-code.spec.ts` fails above them. Raise them only on purpose (a three.js upgrade is its own ticket) and write the new size here.
- **Tests.** `tests/e2e/model-code.spec.ts` (both builds): exactly one viewer chunk, inside the budget, no page's HTML names it, and loading every page of the build requests no viewer code. `tests/e2e/blog-models.fixture.spec.ts` (fixture build): the figures, the viewer starting and rendering (a screenshot changes after an arrow key and returns on Home), Escape and Show picture, one viewer at a time, slow rotation and reduced motion, the failure note (blocked file, no WebGL), no button without JavaScript, and the chunk requested on the first press and not before. Unit tests: `tests/unit/posts-models.test.ts`, `model-metadata.test.ts`, `post-body.test.tsx` (the wrapper, with the viewer replaced) and `model-viewer.test.ts` (the viewer's cleanup when it is stopped or fails while building).

## Test fixture
- `tests/fixtures/posts/` holds two test posts (one with code blocks in several languages, one with an unknown and one with no language, and a GFM table; the second sits 30 minutes after midnight UTC for the time-zone tests). They load only when `BLOG_FIXTURES=1`.
- `npm run e2e` builds with the flag through `scripts/run-e2e.mjs fixture` (which calls `scripts/build-fixture.mjs`, Windows-safe). The default build never reads them; `npm run e2e:default` tests that build.
- `npm run check:fixture` fails when a fixture slug or title is anywhere in `out/`; CI runs it after the default build and `deploy.yml` runs it before upload.

## Links to other sites in posts
`rehypeExternalLinks` in `lib/posts/markdown.ts` runs after `rehype-sanitize`: every `a` with an absolute `http(s)` href to another origin than the site's gets `target="_blank"`, `rel="noopener noreferrer"` and a trailing `<span class="visually-hidden"> (opens in a new tab)</span>`. Same-origin and relative links are unchanged. A hand-written `target` or `rel` never survives (raw HTML is refused and sanitize strips them). Nothing is needed in a post file. The rule is the same as `ExternalLink` (see `pages.md`).
