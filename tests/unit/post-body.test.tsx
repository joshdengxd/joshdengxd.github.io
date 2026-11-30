import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PostBody } from "@/app/blog/_components/post-body";

// The viewer module holds all the three.js code; here it is replaced, so these tests see only what the wrapper does.
const click = async (element: HTMLElement) => {
  await act(async () => {
    fireEvent.click(element);
  });
};

const dispose = vi.fn();
const startViewer = vi.fn();
vi.mock("@/app/blog/_components/model-viewer", () => ({
  startViewer: (...args: unknown[]) => startViewer(...args),
}));

const figure = (model: string, alt: string) =>
  `<figure data-model="/blog/p/${model}.glb"><div><img src="/blog/p/${model}.webp" alt="${alt}" width="4" height="3"></div><figcaption>${alt}</figcaption></figure>`;
const PICTURE = '<figure><div><img src="/blog/p/a.svg" alt="A picture" width="4" height="3"></div></figure>';
const HTML = `<p>Intro</p>${figure("one", "First model")}${PICTURE}${figure("two", "Second model")}`;

function fakeViewer() {
  const canvas = document.createElement("canvas");
  canvas.tabIndex = 0;
  return { canvas, dispose };
}

beforeEach(() => {
  dispose.mockReset();
  startViewer.mockReset();
  startViewer.mockImplementation(async (container: HTMLElement) => {
    const viewer = fakeViewer();
    container.appendChild(viewer.canvas);
    return viewer;
  });
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.querySelectorAll("canvas").forEach((canvas) => canvas.remove()); // a test may add one to the body
});

describe("post body with 3D models (ticket #96)", () => {
  it("adds a View in 3D button to each model figure only, and loads no viewer code yet", async () => {
    render(<PostBody html={HTML} className="prose" />);
    const buttons = await screen.findAllByRole("button", { name: /^View in 3D: / });
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
      "View in 3D: First model",
      "View in 3D: Second model",
    ]);
    expect(screen.getAllByRole("button")).toHaveLength(2); // none on the picture figure
    expect(startViewer).not.toHaveBeenCalled();
  });

  it("starts the viewer on the press, with the model's address and the reduced-motion preference", async () => {
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true }));
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    await waitFor(() => expect(startViewer).toHaveBeenCalledTimes(1));
    expect(startViewer.mock.calls[0][1]).toBe("/blog/p/one.glb");
    expect(startViewer.mock.calls[0][2]).toMatchObject({ still: true });
    expect(await screen.findByRole("button", { name: "Show picture" })).toBeInTheDocument();
    expect(screen.getByText(/Drag to rotate/)).toBeInTheDocument();
  });

  it("stops the first viewer when a second one starts, and restores its still picture", async () => {
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    await screen.findByRole("button", { name: "Show picture" });
    await click(screen.getByRole("button", { name: "View in 3D: Second model" }));
    await waitFor(() => expect(startViewer).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(dispose).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "View in 3D: First model" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Show picture" })).toHaveLength(1);
  });

  it("restores the still picture and the focus with Show picture and with Escape", async () => {
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    await click(await screen.findByRole("button", { name: "Show picture" }));
    const start = await screen.findByRole("button", { name: "View in 3D: First model" });
    expect(dispose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(start).toHaveFocus());

    await click(start);
    await screen.findByRole("button", { name: "Show picture" });
    const canvas = document.querySelector("canvas");
    expect(canvas).not.toBeNull();
    await act(async () => {
      fireEvent.keyDown(canvas as HTMLCanvasElement, { key: "Escape" });
    });
    await screen.findByRole("button", { name: "View in 3D: First model" });
    expect(dispose).toHaveBeenCalledTimes(2);
  });

  it.each(["loading", "ready"])("Escape on Show picture stops a %s viewer and restores focus", async (state) => {
    if (state === "loading") {
      startViewer.mockImplementation(() => new Promise(vi.fn()));
    }
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    const stop = screen.getByRole("button", { name: "Show picture" });
    if (state === "ready") {
      expect(screen.getByRole("group", { name: "3D model: First model" })).toHaveFocus();
      stop.focus();
    }
    expect(stop).toHaveFocus();
    fireEvent.keyDown(stop, { key: "Escape" });
    expect(await screen.findByRole("button", { name: "View in 3D: First model" })).toHaveFocus();
    expect(startViewer.mock.calls[0][2].signal.aborted).toBe(true);
  });

  it("keeps the still picture and says so when the viewer cannot start", async () => {
    startViewer.mockRejectedValue(new Error("no WebGL"));
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    // The note is shown, and a live region that stays in the page announces it to a screen reader.
    expect(await screen.findAllByText("The 3D model could not be shown.")).toHaveLength(2); // the note and the live region
    // Each model figure has its own live region; only the one of the figure that failed has text.
    expect(screen.getAllByRole("status").map((el) => el.textContent)).toContain("The 3D model could not be shown.");
    expect(screen.getByAltText("First model")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View in 3D: First model" })).toBeInTheDocument(); // can try again
    await click(screen.getByRole("button", { name: "View in 3D: First model" }));
    await waitFor(() => expect(startViewer).toHaveBeenCalledTimes(2));
  });

  it("moves focus to Show picture when the viewer starts, and into the viewer when it is ready", async () => {
    let resolve!: (viewer: ReturnType<typeof fakeViewer>) => void;
    startViewer.mockImplementation(() => new Promise((done) => (resolve = done)));
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    const stop = await screen.findByRole("button", { name: "Show picture" });
    await waitFor(() => expect(stop).toHaveFocus());
    await act(async () => {
      const viewer = fakeViewer();
      document.body.appendChild(viewer.canvas);
      resolve(viewer);
    });
    await waitFor(() => expect(document.querySelector("canvas")).toHaveFocus());
  });

  it("keeps the focus on the viewer you started last, also when its figure comes before the running one", async () => {
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: Second model" }));
    await waitFor(() => expect(document.querySelector("canvas")).toHaveFocus());
    await click(screen.getByRole("button", { name: "View in 3D: First model" }));
    await waitFor(() => expect(dispose).toHaveBeenCalledTimes(1)); // the second one stopped
    await waitFor(() => expect(document.querySelectorAll("canvas")).toHaveLength(1));
    // The stopped figure must not take the focus back from the one that just started.
    await waitFor(() => expect(document.querySelector("canvas")).toHaveFocus());
    expect(screen.getByRole("button", { name: "View in 3D: Second model" })).not.toHaveFocus();
  });

  it("does not take the focus back when the reader has moved on while the viewer stopped", async () => {
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    const stop = await screen.findByRole("button", { name: "Show picture" });
    const elsewhere = document.createElement("button");
    document.body.appendChild(elsewhere);
    try {
      elsewhere.focus();
      await click(stop);
      await screen.findByRole("button", { name: "View in 3D: First model" });
      expect(elsewhere).toHaveFocus();
    } finally {
      elsewhere.remove();
    }
  });

  it("cancels a load that is still running: Show picture aborts it and the late viewer is disposed", async () => {
    let resolve!: (viewer: ReturnType<typeof fakeViewer>) => void;
    startViewer.mockImplementation(() => new Promise((done) => (resolve = done)));
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    expect(screen.getAllByRole("status").map((el) => el.textContent)).toContain("Loading 3D model");
    await click(await screen.findByRole("button", { name: "Show picture" }));
    expect(startViewer.mock.calls[0][2].signal.aborted).toBe(true);
    expect(dispose).not.toHaveBeenCalled(); // nothing was built yet
    await act(async () => {
      resolve(fakeViewer()); // the load finishes after the cancel
    });
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(document.querySelector("canvas")).toBeNull();
    expect(screen.getByRole("button", { name: "View in 3D: First model" })).toBeInTheDocument();
    expect(screen.queryByText("Loading 3D model…")).toBeNull();
    expect(screen.queryAllByText("The 3D model could not be shown.")).toHaveLength(0); // a cancel is not a failure
  });

  it("starting again before the cancelled load ends keeps only the new viewer", async () => {
    const resolvers: ((viewer: ReturnType<typeof fakeViewer>) => void)[] = [];
    startViewer.mockImplementation(
      (container: HTMLElement) =>
        new Promise((done) => {
          resolvers.push((viewer) => {
            container.appendChild(viewer.canvas);
            done(viewer);
          });
        }),
    );
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    await click(await screen.findByRole("button", { name: "Show picture" }));
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    await waitFor(() => expect(resolvers).toHaveLength(2));
    const first = fakeViewer();
    const second = fakeViewer();
    await act(async () => {
      resolvers[0](first); // the old load ends late
      resolvers[1](second);
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Show picture" })).toBeInTheDocument());
    expect(dispose).toHaveBeenCalledTimes(1); // only the first, the cancelled one
    expect(document.querySelectorAll("canvas")).toHaveLength(1);
  });

  it("clears an old failure note when another figure starts", async () => {
    startViewer.mockRejectedValueOnce(new Error("no WebGL"));
    render(<PostBody html={HTML} className="prose" />);
    await click(await screen.findByRole("button", { name: "View in 3D: First model" }));
    expect(await screen.findAllByText("The 3D model could not be shown.")).toHaveLength(2);
    await click(screen.getByRole("button", { name: "View in 3D: Second model" }));
    await screen.findByRole("button", { name: "Show picture" });
    expect(screen.queryAllByText("The 3D model could not be shown.")).toHaveLength(0);
  });

  it("ignores a figure whose model address is not in /blog/", async () => {
    const foreign =
      '<figure data-model="https://example.com/x.glb"><div><img src="/a.webp" alt="Foreign"></div></figure>';
    render(<PostBody html={`${foreign}${figure("one", "First model")}`} className="prose" />);
    await screen.findByRole("button", { name: "View in 3D: First model" });
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("leaves a post without models alone", () => {
    render(<PostBody html={`<p>Text</p>${PICTURE}`} className="prose" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
