/** Where the site lives. One form (with the trailing slash on pages) in canonical tags and the sitemap. */
export const SITE_ORIGIN = "https://joshdengxd.github.io";
export const SITE_NAME = "Xindong Deng (Josh)";

/** The site's GitHub URLs, defined once; a unit test keeps the owner URL out of every other source file. */
export const GITHUB_OWNER_URL = "https://github.com/joshdengxd";
export const repoUrl = (name: string) => `${GITHUB_OWNER_URL}/${name}`;
export const SITE_REPO_URL = repoUrl("joshdengxd.github.io");

/** Where the full record of changes lives (linked from "How this site is built"). */
export const PROJECT_BOARD_URL = "https://github.com/users/joshdengxd/projects/1";
export const MERGED_PRS_URL = `${SITE_REPO_URL}/pulls?q=is%3Apr+is%3Amerged`;

/**
 * The one ticket "How this site is built" walks through, and its pull request: the only issue and PR links on that
 * page. A fixed example, so the page still needs no edit per PR.
 */
export const EXAMPLE_TICKET_URL = `${SITE_REPO_URL}/issues/26`;
export const EXAMPLE_PR_URL = `${SITE_REPO_URL}/pull/40`;
