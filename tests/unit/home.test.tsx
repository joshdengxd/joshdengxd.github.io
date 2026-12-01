import { render, screen, within } from "@testing-library/react";
import { HOME_LABEL } from "@/app/_shell/links";
import NotFound, { metadata as notFoundMetadata } from "@/app/not-found";
import { HomeView } from "@/app/_home/home-view";

const Home = () => <HomeView posts={[]} />;

describe("home page and 404", () => {
  it("home shows the name as a plain heading (not a link), revealed line by line", () => {
    render(<Home />);
    const h1 = screen.getByRole("heading", { level: 1, name: "Josh Deng" });
    expect(within(h1).queryByRole("link")).toBeNull();
    expect(h1.querySelectorAll(".reveal-mask > .reveal-line")).toHaveLength(2);
    expect(h1.querySelector(".name-first")).toHaveTextContent("Josh");
    expect(h1.querySelector(".name-last")).toHaveTextContent("Deng");
    expect(screen.queryByRole("link", { name: HOME_LABEL })).toBeNull(); // the home link is the shell's wordmark
  });

  it("home does not link to the design specimen", () => {
    const { container } = render(<Home />);
    expect(container.querySelector('a[href^="/design"]')).toBeNull();
  });

  it("an empty blog adds no links to the homepage content", () => {
    const { container } = render(<Home />);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(container.querySelector("a")).toBeNull();
  });

  it.each([1, 2])("shows all %i available posts and the archive link", (count) => {
    const posts = Array.from({ length: count }, (_, i) => ({
      title: `Essay ${i}`,
      slug: `essay-${i}`,
      summary: `Summary ${i}`,
      date: "2026-11-15T18:00:00Z",
      tags: [],
      html: "",
    }));
    render(<HomeView posts={posts} />);
    const section = within(screen.getByRole("region", { name: "Latest posts" }));
    expect(section.getAllByRole("link").map((link) => link.textContent)).toEqual([
      ...posts.map((post) => post.title),
      "All blog posts",
    ]);
    expect(section.getAllByRole("listitem")).toHaveLength(count);
  });

  it("404 has a title and links back home", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByText("This page does not exist.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the home page" })).toHaveAttribute("href", "/");
    expect(notFoundMetadata.title).toBe("Page not found");
  });
});
