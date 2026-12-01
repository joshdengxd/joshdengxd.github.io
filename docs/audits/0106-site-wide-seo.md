# Site-wide SEO audit

All 15 intended pages served their expected content and were reachable within two links of the homepage. The first improvements worth making are on the blog archive and on the shared-skills project page: tell search readers what the journal covers and give project readers a direct route to an essay illustrating independent verification. The three article descriptions already identify specific experiences.

## Snapshot and reproduction

Production origin [https://joshdengxd.github.io](https://joshdengxd.github.io/). Observed 2026-12-01T20:06:50+00:00 through 2026-12-01T20:06:53+00:00 UTC. The initial and final homepage GETs, the detached source HEAD and the exported homepage commit meta all identified [`e2c47a669cce4fde9a9bb1e5efbaa3f865819013`](https://github.com/joshdengxd/joshdengxd.github.io/commit/e2c47a669cce4fde9a9bb1e5efbaa3f865819013).

Node 26.14.0, npm 10.9.2, Next.js 16.4.6, Playwright 1.65.1. HTTP/HTML collection used Python 3.10.6, Requests 2.32.3 and Beautiful Soup 4.12.3. The default fixture guard found four fixture terms and zero leaks. All 15 tests in the export audit passed. Run these commands from the repository root with Node 26 in a clean shell (POSIX syntax below). Use a new disposable destination each time and remove that clone after inspection.

```sh
git clone --no-checkout . drafts/seo-106-replay
cd drafts/seo-106-replay
git checkout --detach e2c47a669cce4fde9a9bb1e5efbaa3f865819013
unset BLOG_FIXTURES GITHUB_SHA COMMIT_SHA
git rev-parse HEAD
npm ci
npm run e2e:default -- tests/e2e/out-audit.spec.ts
```

Rebuild the expected set from the five fixed routes, project slugs in `lib/projects.ts`, filenames in `content/posts` and distinct front-matter tags. List every exported HTML file outside `_next`, map `index.html` to its enclosing slash URL and keep standalone HTML filenames. Parse sitemap XML as a list before counting duplicates. For HTTP replay, GET each URL in the tables and keep redirect history, final URL, headers and the initial response body. Compare the H1, identifying body copy, metadata and hyperlinks with the corresponding export. This example runs from the clone root and prints the relevant fields for a single URL:

```sh
python - /blog/ <<'PY'
import sys, requests
from bs4 import BeautifulSoup
from pathlib import Path
path = sys.argv[1]
response = requests.get("https://joshdengxd.github.io" + path, timeout=25)
response.encoding = "utf-8"
print([(r.status_code, r.headers.get("Location")) for r in response.history],
      response.status_code, response.url, response.headers.get("X-Robots-Tag"))
file = Path("out") / path.lstrip("/")
if file.is_dir(): file /= "index.html"
for raw in [response.text] + ([file.read_text(encoding="utf-8")] if file.is_file() else []):
    doc = BeautifulSoup(raw, "html.parser")
    for selector in ['meta[name=commit]', 'title', 'meta[name=description]', 'main h1',
                     'main p', 'meta[name=robots]', 'link[rel=canonical]', 'a[href]']:
        print(selector, [e.get("content") or e.get("href") or e.get_text(" ", strip=True)
                         for e in doc.select(selector)])
PY
```

For reachability, start a queue at `/`. For each fetched HTML document resolve each static `a[href]` against its final URL. Ignore fragment-only navigation, off-site URLs and asset targets. Enqueue unseen same-origin document paths and retain their first parent. Following parents back to the homepage reproduces the paths below. A missing target is recorded with its source page and literal href. For controls, also inspect links from every intended page even if a page is absent from the sitemap. Recheck the homepage commit after the last GET before comparing results across environments.

## Coverage

| Family | Expected indexable | Exported HTML | Production sitemap locations |
|---|---:|---:|---:|
| Main pages | 5 | 5 | 5 |
| Project details | 3 | 3 | 3 |
| Articles | 3 | 3 | 3 |
| Tag archives | 4 | 4 | 4 |
| Design specimen | 0 | 1 | 0 |
| Error documents | 0 | 3 | 0 |
| **Total** | **15** | **19** | **15** |

The exported and production sitemaps contained the same 15 absolute URLs, each once. Zero expected URLs missing, sitemap-only URLs, unexplained exports or orphan pages. The four exclusions are identified below.

## Technical results

For every row, the linked URL is both the requested and final URL. Each GET returned **200 with zero hops**, with one absolute self-canonical equal to that URL, one matching sitemap location, no robots meta and no X-Robots-Tag header. Static H1, page cues, title, description, canonical, commit meta and document links agreed between the export and production. All internal document links from the intended pages resolved; no unintended redirects or soft 404s among those pages.

| Intended page / final URL | Observed H1 | Identifying body cue | Crawl path from homepage | Result |
|---|---|---|---|---|
| [/](https://joshdengxd.github.io/) | Josh Deng | Xindong Deng (Josh). A software developer since 2018 and an AI-native builder, in Alberta, Canada. | `/` | Pass |
| [/about/](https://joshdengxd.github.io/about/) | About | Who I am, what I am learning and how I work. | `/` → `/about/` | Pass |
| [/blog/](https://joshdengxd.github.io/blog/) | Blog | I think of this blog as a journal. It鈥檚 where I write about what鈥檚 been on my mind and what I鈥檓 learning along the way. If something here helps you, I鈥檓 glad I shared it. | `/` → `/blog/` | Pass |
| [/blog/how-ai-flipped-the-way-i-learn/](https://joshdengxd.github.io/blog/how-ai-flipped-the-way-i-learn/) | Learning Top-Down With AI: Two Notes From This Week | This week I watched a video about how to learn with AI | `/` → `/blog/how-ai-flipped-the-way-i-learn/` | Pass |
| [/blog/how-do-i-trust-my-agents-more/](https://joshdengxd.github.io/blog/how-do-i-trust-my-agents-more/) | How do I trust my agents more? | All Code Is Slop (Except Mine) | `/` → `/blog/how-do-i-trust-my-agents-more/` | Pass |
| [/blog/how-my-agents-learn-the-way-i-work/](https://joshdengxd.github.io/blog/how-my-agents-learn-the-way-i-work/) | How My Agents Learn the Way I Work | Have you ever corrected an agent, opened a fresh session | `/` → `/blog/how-my-agents-learn-the-way-i-work/` | Pass |
| [/blog/tags/agents/](https://joshdengxd.github.io/blog/tags/agents/) | Tagged agents | Posts tagged agents , newest first. All posts | `/` → `/blog/` → `/blog/tags/agents/` | Pass |
| [/blog/tags/ai/](https://joshdengxd.github.io/blog/tags/ai/) | Tagged ai | Posts tagged ai , newest first. All posts | `/` → `/blog/` → `/blog/tags/ai/` | Pass |
| [/blog/tags/learning/](https://joshdengxd.github.io/blog/tags/learning/) | Tagged learning | Posts tagged learning , newest first. All posts | `/` → `/blog/` → `/blog/tags/learning/` | Pass |
| [/blog/tags/verification/](https://joshdengxd.github.io/blog/tags/verification/) | Tagged verification | Posts tagged verification , newest first. All posts | `/` → `/blog/` → `/blog/tags/verification/` | Pass |
| [/how-this-site-is-built/](https://joshdengxd.github.io/how-this-site-is-built/) | How this site is built | Every change here goes through a ticket, checks and a pull request. Agents, code and tests verify the work; I decide what gets built and sample the results. The record is public. | `/` → `/how-this-site-is-built/` | Pass |
| [/projects/](https://joshdengxd.github.io/projects/) | Projects | My public repositories and what each one does. | `/` → `/projects/` | Pass |
| [/projects/job-search-skills/](https://joshdengxd.github.io/projects/job-search-skills/) | job-search-skills | Agent skills for an evidence-based job search: posting checks, tailoring from verified facts, independent audits. | `/` → `/projects/` → `/projects/job-search-skills/` | Pass |
| [/projects/josh-shared-skills/](https://joshdengxd.github.io/projects/josh-shared-skills/) | josh-shared-skills | Agent skills for the delivery cycle: refine, build and evaluate, ship, investigate with data. | `/` → `/projects/` → `/projects/josh-shared-skills/` | Pass; F2 opportunity |
| [/projects/this-site/](https://joshdengxd.github.io/projects/this-site/) | This site | This personal site and blog, built with the shared skills. | `/` → `/projects/` → `/projects/this-site/` | Pass |

## Editorial results

The two middle columns transcribe the initial production HTML after entity decoding. Verdicts assess the title and description together against the page a reader would open.

| Page | HTML title | Meta description | Verdict and reason |
|---|---|---|---|
| [/](https://joshdengxd.github.io/) | Xindong Deng (Josh) | Personal site of Xindong Deng (Josh), a software developer in Alberta, Canada: agent-assisted delivery, public repos and learning notes. | Pass. The name identifies the person and the description names the work and location. |
| [/about/](https://joshdengxd.github.io/about/) | About 路 Xindong Deng (Josh) | Who Xindong Deng (Josh) is: a software developer in Alberta, Canada, his background and how he works. | Pass. The description distinguishes the biography from the site introduction. |
| [/blog/](https://joshdengxd.github.io/blog/) | Blog 路 Xindong Deng (Josh) | A personal journal of what鈥檚 been on my mind and what I鈥檓 learning along the way. | F1. The journal voice is accurate, but neither field identifies a subject covered by the essays. |
| [/blog/how-ai-flipped-the-way-i-learn/](https://joshdengxd.github.io/blog/how-ai-flipped-the-way-i-learn/) | Learning Top-Down With AI: Two Notes From This Week 路 Xindong Deng (Josh) | Making clothes for a game character taught me two ways to learn with AI: start with a problem I care about, and ask for a simpler explanation when I get stuck. | Pass. Game-character clothing supplies a concrete example of learning with AI. |
| [/blog/how-do-i-trust-my-agents-more/](https://joshdengxd.github.io/blog/how-do-i-trust-my-agents-more/) | How do I trust my agents more? 路 Xindong Deng (Josh) | Notes on Lauren Tan's talk about trusting coding agents, and where it matches what I have seen: clean code, fewer documents, and agents that verify their own work. | Pass. Names the talk, coding agents and self-verification. |
| [/blog/how-my-agents-learn-the-way-i-work/](https://joshdengxd.github.io/blog/how-my-agents-learn-the-way-i-work/) | How My Agents Learn the Way I Work 路 Xindong Deng (Josh) | How I use /wrap-up to carry successful ways of working from one agent session into the next, from design exploration to independent review. | Pass. Names /wrap-up and the repeated-session problem. |
| [/blog/tags/agents/](https://joshdengxd.github.io/blog/tags/agents/) | Posts tagged agents 路 Xindong Deng (Josh) | Blog posts tagged agents, newest first. | F3. Describes sorting and repeats the tag; gives no example of the writing. |
| [/blog/tags/ai/](https://joshdengxd.github.io/blog/tags/ai/) | Posts tagged ai 路 Xindong Deng (Josh) | Blog posts tagged ai, newest first. | F3. Describes sorting and repeats the tag; gives no example of the writing. |
| [/blog/tags/learning/](https://joshdengxd.github.io/blog/tags/learning/) | Posts tagged learning 路 Xindong Deng (Josh) | Blog posts tagged learning, newest first. | F3. Describes sorting and repeats the tag; gives no example of the writing. |
| [/blog/tags/verification/](https://joshdengxd.github.io/blog/tags/verification/) | Posts tagged verification 路 Xindong Deng (Josh) | Blog posts tagged verification, newest first. | F3. Describes sorting and repeats the tag; gives no example of the writing. |
| [/how-this-site-is-built/](https://joshdengxd.github.io/how-this-site-is-built/) | How this site is built 路 Xindong Deng (Josh) | The ticket cycle, the skills this site is built with, what it is made of, and where the full record of changes lives. | Pass. Identifies the delivery workflow, skills and public change record. |
| [/projects/](https://joshdengxd.github.io/projects/) | Projects 路 Xindong Deng (Josh) | The public GitHub repos behind this site: shared agent skills, a job-search skill set, and the site itself. | Pass. Names all three kinds of repository in the collection. |
| [/projects/job-search-skills/](https://joshdengxd.github.io/projects/job-search-skills/) | job-search-skills 路 Xindong Deng (Josh) | Agent skills for an evidence-based job search: posting checks, tailoring from verified facts, independent audits. | Pass. Names concrete job-search tasks and the evidence constraint. |
| [/projects/josh-shared-skills/](https://joshdengxd.github.io/projects/josh-shared-skills/) | josh-shared-skills 路 Xindong Deng (Josh) | Agent skills for the delivery cycle: refine, build and evaluate, ship, investigate with data. | Pass. Identifies the delivery stages covered by the skills. |
| [/projects/this-site/](https://joshdengxd.github.io/projects/this-site/) | This site 路 Xindong Deng (Josh) | This personal site and blog, built with the shared skills. | F4. Both fields refer to the site indirectly; the concrete product or workflow is hard to identify in isolation. |

## Discovery controls

The following were direct GETs (zero hops) with no X-Robots-Tag header. No intended page linked to an excluded HTML destination. The sitemap URL in robots.txt is a crawler reference. An HTTP 200 at an explicitly exported error document is expected on this static host; the invented path separately exercises the real missing-URL response.

| Control / expected behavior | Observed result | Sitemap entries / incoming reader links | Verdict |
|---|---|---|---|
| [/robots.txt](https://joshdengxd.github.io/robots.txt) | 200; User-Agent: *, Allow: /, declares https://joshdengxd.github.io/sitemap.xml | 0 / 0 | Pass |
| [/sitemap.xml](https://joshdengxd.github.io/sitemap.xml) | 200; valid XML, 15 unique page locations, same list as export | 0 / 0 | Pass |
| [/404.html](https://joshdengxd.github.io/404.html) | Emitted; HTTP 200; Page not found; noindex | 0 / 0 | Pass |
| [/404/](https://joshdengxd.github.io/404/) | Emitted; HTTP 200; Page not found; noindex | 0 / 0 | Pass |
| [/_not-found/](https://joshdengxd.github.io/_not-found/) | Emitted; HTTP 200; Page not found; noindex | 0 / 0 | Pass |
| [/blog/_none/](https://joshdengxd.github.io/blog/_none/) | Absent from export; HTTP 404; Page not found; noindex | 0 / 0 | Pass |
| [/blog/blog-engine-fixture-early/](https://joshdengxd.github.io/blog/blog-engine-fixture-early/) | Absent from export; HTTP 404; Page not found; noindex | 0 / 0 | Pass |
| [/blog/blog-engine-fixture/](https://joshdengxd.github.io/blog/blog-engine-fixture/) | Absent from export; HTTP 404; Page not found; noindex | 0 / 0 | Pass |
| [/blog/tags/_none/](https://joshdengxd.github.io/blog/tags/_none/) | Absent from export; HTTP 404; Page not found; noindex | 0 / 0 | Pass |
| [/design/](https://joshdengxd.github.io/design/) | Emitted; HTTP 200; Design language; noindex, nofollow | 0 / 0 | Pass |
| [/seo-audit-106-missing-page/](https://joshdengxd.github.io/seo-audit-106-missing-page/) | Absent from export; HTTP 404; Page not found; noindex | 0 / 0 | Pass |

## Findings and limits

| ID / priority | Affected pages | Expected and observed evidence | Impact and next action |
|---|---|---|---|
| F1 · Medium | Blog index | GET `/blog/` and inspect the title and description above. “A personal journal of what’s been on my mind” conveys the format but gives no example of a topic. | Readers looking for coding-agent verification or learning with AI have little basis for choosing the archive. Keep the journal voice and add one concrete subject from the published essays to its description. |
| F2 · Medium | Shared-skills project → agent-trust essay | GET `/projects/josh-shared-skills/` and inspect its main text and anchors. “Fresh agents independently verify the behaviour and review the code” raises the verification question; no in-context link leads to `/blog/how-do-i-trust-my-agents-more/`. The essay is already reachable from the homepage. | A reader interested in the practice must find the example elsewhere. Link the verification passage to the essay using a description of what the reader will learn. |
| F3 · Low | All four tag archives: agents, ai, learning, verification | Compare the four tag rows above. Each description says “Blog posts tagged [tag], newest first.” All are unique; the wording adds only sort order to the title. | Readers cannot tell what the tag means in this journal. Give each tag a short scope grounded in its published posts, starting with the overlapping agents and verification lists. |
| F4 · Low | This site project | GET `/projects/this-site/`. “This site” and “This personal site and blog, built with the shared skills.” give little context to someone seeing the project for the first time. | Name the repository or the delivery workflow it demonstrates in the project description. |

No high-priority crawl or indexability defect was observed. These are URL-level observations and editorial judgments at the recorded revision. Actual search-engine indexing, query impressions, click-through rates and changes in ranking were unverified because this audit used public HTML and HTTP evidence; those outcomes would require search-provider data. External destinations and non-document assets were outside the internal discovery crawl.
