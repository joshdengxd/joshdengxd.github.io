# PRD-0002: 3D models in blog posts

- Status: Approved (2026-11-29)
- Created: 2026-11-29
- Tickets: GitHub issues labelled `prd-0002`

## Summary
A blog post can show a 3D model the reader can rotate and zoom. The author adds one `.glb` file and one line of Markdown; the build checks it, the page shows a still picture first, and the interactive viewer loads only when the reader presses a button.

## Why
The blog is a personal journal of learning notes ([#90](https://github.com/joshdengxd/joshdengxd.github.io/issues/90)). Some notes, such as learning 3D modeling, are easier to follow when the reader can turn the model around. Today posts take Markdown and still images only (`docs/context/blog.md`).

## Goals
1. One line in a post, `![alt](model.glb "Caption")`, shows an interactive 3D model.
2. Pages without a model do not get heavier, and no 3D code loads before the reader presses a start button.
3. A reader without JavaScript, without WebGL, or with reduced motion enabled still sees the post and a still picture of the model.
4. The viewer looks like the rest of the site: design tokens, light and dark, keyboard use.

## Non-goals
Augmented reality, animation playback, several models in one viewer, model editing, third-party embeds (Sketchfab or similar), video, a model gallery page, model hosting outside this repository.

## Requirements
1. **Syntax and rules.** Same rules as pictures: the model stands alone in its own paragraph at the top level, alt text is required, the file is in `public/blog/<slug>/`, the file name must match exactly. Accepted format: `.glb` only. A bad reference fails `npm run build` with `content/posts/<file>.md: body: line N: <message>`. Raw HTML in posts stays refused; no MDX.
2. **Still picture.** Every model has a still picture next to it with the same name and a `.webp` extension (`model.glb` and `model.webp`), required, checked at build. It is the first thing on the page and the only thing shown without JavaScript, without WebGL, or when the reader prefers reduced motion (the viewer then starts on request).
3. **Viewer.** Orbit and zoom with mouse, touch and keyboard (visible focus, key controls described next to the viewer). Starts when the reader presses a start button. The canvas is transparent over the figure's plate, which looks the same in light and dark; buttons and focus ring follow the tokens. Automatic slow rotation only without reduced motion, and it stops on first interaction.
4. **Weight.** The viewer code is loaded only when a reader starts a viewer (a dynamic import, not in the shared bundle). A post's `.glb` is at most 5 MiB; the build fails above that. Meshopt compression is supported; Draco is not.
5. **Privacy.** Before a model is committed, its metadata (author, tool, original file names, comments) is checked and stripped. Models and still pictures in the repository show only what the owner approves on the ticket.
6. **No third parties at runtime.** The 3D library is a dependency bundled by the build; nothing is fetched from a CDN. Fonts, scripts and models all come from this site.
7. **Figure output.** `<figure>` with the still picture, a caption, a button to start the viewer, and the same plate colour as pictures. The picture reserves its space from the real aspect ratio, so nothing shifts when the viewer starts.
8. **Failure.** If the model fails to load or WebGL is unavailable, the still picture stays and a short note says the model could not be shown.
9. **Tests.** Unit tests for the build rules (every failure above). An end-to-end test on a fixture post checks the still picture, starts the viewer and sees a rendered canvas (software WebGL in Chromium), checks keyboard operation, and checks that a page without a model loads no 3D code. A procedurally generated teapot serves as the fixture model; like the existing fixture post it lives under `tests/fixtures/`, never in `public/`, and `check:fixture` fails if it appears in `out/`.
10. **CI stays light.** The new e2e runs only where e2e already runs (manual run or Dependabot PR); `checks` on an ordinary PR stays within its time budget.

## Technical approach (to confirm in refinement)
| Area | Choice | Why |
|---|---|---|
| 3D library | three.js with `GLTFLoader` and `OrbitControls`, no React wrapper | Small, no extra dependency; full control of look and keyboard use. |
| Loading | Client component with a dynamic import, started by the start button | Keeps other pages free of 3D code. |
| Build rules | Extend `rehypePictures` in `lib/posts/markdown.ts` (or a sibling plugin), after `rehype-sanitize`, as pictures do | Same safety model: sanitizing is unchanged. |
| Still pictures | Authored by the owner (a render or a screenshot), decided | Needed for no-JS and for the first paint; no build-time rendering. |
| Alternative | Google `<model-viewer>`: less code, built-in poster and accessibility, less control of look | Considered; three.js chosen for design control. |

## Delivery (proposed tickets)
1. **Model reference in posts:** syntax, build checks, still picture, figure output, fixture teapot, unit tests, `blog.md` update.
2. **Interactive viewer:** lazy-loaded three.js viewer, controls, theme, reduced motion, failure note.
3. **End-to-end and budgets (including a post with two models):** e2e on the fixture, no-3D-code check on other pages, size limits, privacy check for model metadata.

## Decisions (owner, 2026-11-29)
- The still picture is authored by the owner (a render or a screenshot); the build does not render it.
- The 5 MB limit per `.glb` stays.
- A post may contain more than one model; each is its own figure with its own viewer.

## Done when
The three tickets are merged; a post with a `.glb` and a still picture shows the interactive viewer on the live site in light and dark; pages without a model have no 3D code; each ticket's issue shows its refinement and a PR with verification evidence.
