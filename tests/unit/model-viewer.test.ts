import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from "three";
import { startViewer } from "@/app/blog/_components/model-viewer";

// The paths that clean up after a viewer that does not get built (ticket #96). three.js is real except for four parts:
// the loader returns a small model, the renderer and the environment generator are fakes, and the generator can be made
// to throw, so a failure half way through building can be seen. jsdom has no WebGL, so the probe is faked too.
const spies = vi.hoisted(() => ({
  loadAsync: vi.fn(),
  rendererCreated: vi.fn(),
  rendererDispose: vi.fn(),
  rendererLoss: vi.fn(),
  pmremThrows: { value: false },
}));

vi.mock("three/addons/loaders/GLTFLoader.js", () => ({
  GLTFLoader: class {
    setMeshoptDecoder = vi.fn();
    loadAsync(url: string) {
      return spies.loadAsync(url);
    }
  },
}));
vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  return {
    ...actual,
    WebGLRenderer: class {
      domElement = document.createElement("canvas");
      setClearColor = vi.fn();
      setPixelRatio = vi.fn();
      constructor() {
        spies.rendererCreated();
      }
      dispose() {
        spies.rendererDispose();
      }
      forceContextLoss() {
        spies.rendererLoss();
      }
    },
    PMREMGenerator: class {
      constructor() {
        if (spies.pmremThrows.value) {
          throw new Error("environment failed");
        }
      }
      fromScene() {
        return { texture: {}, dispose: vi.fn() };
      }
      dispose = vi.fn();
    },
  };
});

const options = { still: false };
const container = () => document.createElement("div");

let disposeGeometry: ReturnType<typeof vi.spyOn>;
const newModel = () => {
  const geometry = new BoxGeometry();
  disposeGeometry = vi.spyOn(geometry, "dispose");
  return { scene: new Group().add(new Mesh(geometry, new MeshBasicMaterial())) };
};

beforeEach(() => {
  vi.clearAllMocks();
  spies.pmremThrows.value = false;
  spies.loadAsync.mockImplementation(async () => newModel());
  const gl = { getExtension: () => ({ loseContext: vi.fn() }) };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(gl as unknown as RenderingContext);
});
afterEach(() => vi.restoreAllMocks());

describe("the viewer's cleanup (ticket #96)", () => {
  it("fails before the model is fetched when there is no WebGL", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await expect(startViewer(container(), "/m.glb", options)).rejects.toThrow("WebGL is not available");
    expect(spies.loadAsync).not.toHaveBeenCalled();
    expect(spies.rendererCreated).not.toHaveBeenCalled();
  });

  it("builds nothing when it was stopped while the model loaded, and frees the model", async () => {
    const abort = new AbortController();
    spies.loadAsync.mockImplementation(async () => {
      abort.abort(); // the reader pressed Show picture while the download ran
      return newModel();
    });
    await expect(startViewer(container(), "/m.glb", { ...options, signal: abort.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(spies.rendererCreated).not.toHaveBeenCalled(); // no WebGL context for a viewer nobody sees
    expect(disposeGeometry).toHaveBeenCalledTimes(1);
  });

  it("frees the renderer, its context and the model when building fails half way", async () => {
    spies.pmremThrows.value = true;
    await expect(startViewer(container(), "/m.glb", options)).rejects.toThrow("environment failed");
    expect(spies.rendererCreated).toHaveBeenCalledTimes(1);
    expect(spies.rendererDispose).toHaveBeenCalledTimes(1);
    expect(spies.rendererLoss).toHaveBeenCalledTimes(1);
    expect(disposeGeometry).toHaveBeenCalledTimes(1);
  });

  it("also removes the canvas when building fails after it was put into the page", async () => {
    const holder = container();
    // The fake renderer has no setSize, so the first resize, which runs right after the canvas is appended, throws.
    await expect(startViewer(holder, "/m.glb", options)).rejects.toThrow();
    expect(spies.rendererCreated).toHaveBeenCalledTimes(1);
    expect(spies.rendererDispose).toHaveBeenCalledTimes(1);
    expect(holder.querySelector("canvas")).toBeNull();
    expect(disposeGeometry).toHaveBeenCalledTimes(1);
  });

  it("frees nothing it did not build when the model cannot be loaded", async () => {
    spies.loadAsync.mockRejectedValue(new Error("404"));
    await expect(startViewer(container(), "/m.glb", options)).rejects.toThrow("404");
    expect(spies.rendererCreated).not.toHaveBeenCalled();
  });
});
