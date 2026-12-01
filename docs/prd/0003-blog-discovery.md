# Help readers discover the blog

Status: Approved

## Reader problem

An engineer who lands on Josh's homepage learns who he is but cannot see what he has written without opening the blog. A reader searching for a practical question such as “how do I verify a coding agent's work?” may never think to search for Josh by name. Give both readers a short path to a relevant first-hand account.

The site already exports HTML, a sitemap, robots.txt, canonical URLs and social cards. Posts have summaries, publication dates and tag archives. The blog currently has three essays. Search Console coverage and traffic are unknown.

## Latest posts on the homepage

After the personal introduction, show a “Latest post” section with the newest published post’s linked title, date and existing summary. Follow the blog index order and link to the full archive. Omit the section when there are no published posts. Both links must work in the exported HTML, with a keyboard and on a narrow screen. Publishing a newer post should replace the featured post on the same build.

## Site-wide discovery priorities

1. Review the exported homepage, About, Projects, project details, workflow page, blog index, articles and tag archives. Check that each indexable URL returns the intended content, has a descriptive title and summary, and agrees with its sitemap entry and canonical URL. Confirm that design specimens, error pages and fixtures stay out of discovery paths. Record concrete gaps by URL before changing templates.
2. Help people recognize an answer in search results. Review the three essays against one real question each. For example, the essay on agents learning Josh's workflow describes carrying instructions between sessions with `/wrap-up`. Use that concrete detail where the title or summary is vague. Preserve Josh's journal voice and existing URLs. Have Josh review wording changes.
3. Connect implementation to experience. Where the shared-skills project explains wrap-up, link directly to the essay showing it in use. Where an essay discusses independent review, link to the workflow page that shows the checks. Use descriptive links at the point where the reader has a reason to follow them. Verify each destination answers the question raised by its source.

## Measuring the outcome

Before rollout, the owner can use Search Console to inspect one recent article and record an available baseline. Filter the Performance report to individual blog post URLs, excluding the index and tag archives. Compare equal 28-day periods before and after release for impressions, organic clicks and the queries leading to posts. If there is insufficient history, record the first available period as the baseline. Low-volume data is directional. A deployment is accepted on observable site behavior.

For editorial follow-up, review queries with impressions but few clicks alongside the corresponding article title and summary. Use relevant recurring questions to choose the next essay. [Google SEO Starter Guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide) · [Search Console Performance report](https://support.google.com/webmasters/answer/7576553)

## Delivery

First ticket: surface recent posts on the homepage. The site-wide audit and editorial work above are proposed follow-ups for owner review. RSS, paid promotion, tracking scripts and a site redesign are outside this PRD.
