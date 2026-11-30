"use client";

import { lazy, useSyncExternalStore } from "react";
import { formatLocalDate, formatUtcDate } from "@/lib/posts/dates";

const subscribe = () => () => {
  // nothing to unsubscribe from: the value never changes after hydration
};

/**
 * The HTML (and so a reader without JavaScript) has the UTC date. After hydration the text becomes the date in the
 * reader's locale and time zone. useSyncExternalStore gives `false` for the server and for hydration, then `true`,
 * so there is no mismatch and no state set in an effect.
 */
export function PostDate({ iso }: { iso: string }) {
  const inBrowser = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return <time dateTime={iso}>{inBrowser ? formatLocalDate(iso) : formatUtcDate(iso)}</time>;
}

// Use the blog's existing client entry so a post without a model requests no additional script.
const LazyPostBody = lazy(async () => ({ default: (await import("./post-body")).PostBody }));

export function ModelPostBody(props: { html: string; className: string }) {
  return <LazyPostBody {...props} />;
}
