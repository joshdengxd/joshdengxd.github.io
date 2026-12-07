import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPosts } from "@/lib/posts/loader";
import { blogMetadata, hiddenMetadata } from "../_components/metadata";
import { ModelPostBody, PostDate } from "../_components/post-client";
import { TagLinks } from "../_components/tag-links";
import styles from "../blog.module.css";

// Only the posts found at build time exist; any other URL is the 404 page.
export const dynamicParams = false;

// A static export refuses a dynamic route with nothing to generate, so with no posts one hidden page, `_none`, is
// generated. It renders the 404 content with noindex, and is never linked, listed or in the sitemap.
export async function generateStaticParams() {
  const posts = await getPosts();
  return posts.length > 0 ? posts.map((post) => ({ slug: post.slug })) : [{ slug: "_none" }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = (await getPosts()).find((p) => p.slug === slug);
  if (!post) {
    return hiddenMetadata;
  }
  const meta = blogMetadata(post.title, post.summary, `/blog/${post.slug}/`);
  return { ...meta, openGraph: { ...meta.openGraph, type: "article", publishedTime: post.date } };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = (await getPosts()).find((p) => p.slug === slug);
  if (!post) {
    notFound();
  }
  // Only a post with a model uses the client wrapper that adds the 3D viewer; every other post renders as before.
  const hasModels = post.html.includes("<figure data-model=");
  // Post page layout (ticket #120): below 75rem one column (date and tags under the title, then the body); from 75rem the
  // body and a sticky rail (date, tags, "On this page") sit side by side. The rail comes first in the page order, so
  // date and tags are read before the body, as in the header before.
  return (
    <article className={styles.page}>
      <header className={styles.postHeader}>
        <h1 className={styles.postTitle}>{post.title}</h1>
      </header>
      <div className={styles.postColumns}>
        <aside className={styles.postRail} aria-label="About this post">
          <div className={styles.postMeta}>
            <p className={styles.meta}>
              <PostDate iso={post.date} />
            </p>
            <TagLinks tags={post.tags} />
          </div>
          {post.headings.length >= 2 ? (
            <nav className={styles.toc} aria-labelledby="on-this-page">
              <p id="on-this-page" className={styles.tocLabel}>
                On this page
              </p>
              <ol>
                {post.headings.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`}>{h.text}</a>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
        </aside>
        <div className={styles.postBody}>
          {hasModels ? (
            <ModelPostBody html={post.html} className={styles.prose} />
          ) : (
            <div className={styles.prose} dangerouslySetInnerHTML={{ __html: post.html }} />
          )}
        </div>
      </div>
    </article>
  );
}
