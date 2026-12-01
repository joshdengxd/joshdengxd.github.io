import Link from "next/link";
import type { Post } from "@/lib/posts/loader";
import styles from "../blog.module.css";
import { PostDate } from "./post-client";
import { TagLinks } from "./tag-links";

/** Posts as given (the caller sorts, newest first), or the empty state when there are none. */
type PostListProps = { posts: Post[] } & ({ empty: string; variant?: "archive" } | { variant: "home"; empty?: never });

export function PostList({ posts, empty, variant = "archive" }: PostListProps) {
  const Heading = variant === "home" ? "h3" : "h2";
  if (posts.length === 0) {
    return empty ? <p className={styles.empty}>{empty}</p> : null;
  }
  return (
    <ol className={styles.list}>
      {posts.map((post) => (
        <li key={post.slug}>
          <article className={styles.item}>
            <p className={styles.meta}>
              <PostDate iso={post.date} />
            </p>
            <Heading className={styles.itemTitle}>
              <Link href={`/blog/${post.slug}/`}>{post.title}</Link>
            </Heading>
            <p className={styles.summary}>{post.summary}</p>
            {variant === "archive" && <TagLinks tags={post.tags} />}
          </article>
        </li>
      ))}
    </ol>
  );
}
