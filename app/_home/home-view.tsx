import type { CSSProperties } from "react";
import Link from "next/link";
import type { Post } from "@/lib/posts/loader";
import { PostList } from "../blog/_components/post-list";
import styles from "./home.module.css";

const second = { "--reveal-index": 1 } as CSSProperties;

export function HomeView({ posts }: { posts: Post[] }) {
  return (
    <>
      {/* The big name is a plain heading: the small wordmark in the panel is the home link (ticket #33). */}
      <h1 className={`name ${styles.name}`}>
        <span className={styles.nameText}>
          <span className="reveal-mask">
            <span className="reveal-line name-first">Josh</span>
          </span>{" "}
          <span className="reveal-mask">
            <span className="reveal-line name-last" style={second}>
              Deng
            </span>
          </span>
        </span>
      </h1>
      <div className={styles.panel}>
        <section aria-label="Intro">
          <p className={styles.intro}>
            Xindong Deng (Josh). A software developer since 2018 and an AI-native builder, in Alberta, Canada.
          </p>
        </section>
      </div>
      {posts.length > 0 && (
        <section aria-labelledby="latest-posts" className={styles.latest}>
          <h2 id="latest-posts">Latest posts</h2>
          <PostList posts={posts} variant="home" />
          <Link className={styles.archive} href="/blog/">
            All blog posts
          </Link>
        </section>
      )}
    </>
  );
}
