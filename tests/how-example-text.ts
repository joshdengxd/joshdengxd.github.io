// The worked example on How this site is built, word for word as approved in the ticket's refinement (#122). Kept apart
// from the page so the tests compare the page with the approved text, not with itself. Change both together.
export const EXAMPLE_TITLE = "One ticket, start to finish";

export const EXAMPLE_STEPS: readonly [skill: string, step: string][] = [
  [
    "create-ticket",
    "The page listed every part of the site with its pull request, so it needed a hand edit after each one. The ticket asked for a page that stays true without edits.",
  ],
  [
    "refine-ticket",
    "Refinement settled the new sections, seven acceptance criteria, and a test that fails when an installed skill is missing from the page.",
  ],
  [
    "implement-and-verify-ticket",
    "An agent rebuilt the page in a worktree. A fresh reviewer passed it but flagged the link alignment and the spacing between skill groups; both were fixed before the merge.",
  ],
  [
    "land-ticket",
    "After the deploy, a fresh agent fetched the live page and its three record links; all returned 200.",
  ],
];

export const EXAMPLE_CLOSE =
  "From ticket to live check took about four hours. The ticket and its pull request hold the full record.";
