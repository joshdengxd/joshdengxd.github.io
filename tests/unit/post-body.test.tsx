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
afterEach(() => vi.unstubAllGlobals());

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
    expect(startViewer.mock.calls[0][2]).toEqual({ still: true });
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

  it("leaves a post without models alone", () => {
    render(<PostBody html={`<p>Text</p>${PICTURE}`} className="prose" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
