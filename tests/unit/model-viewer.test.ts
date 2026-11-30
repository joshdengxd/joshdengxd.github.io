import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Texture,
  type LoadingManager,
  Vector3,
  type PerspectiveCamera,
} from "three";
import { startViewer } from "@/app/blog/_components/model-viewer";

// The paths that clean up after a viewer that does not get built (ticket #96). three.js is real except for four parts:
// the loader returns a small model, the renderer and the environment generator are fakes, and the generator can be made
// to throw, so a failure half way through building can be seen. jsdom has no WebGL, so the probe is faked too.
const spies = vi.hoisted(() => ({
  loadAsync: vi.fn(),
  rendererCreated: vi.fn(),
  rendererDispose: vi.fn(),
  rendererLoss: vi.fn(),
  render: vi.fn<(scene: Group, camera: PerspectiveCamera) => void>(),
  environmentDispose: vi.fn(),
  pmremDispose: vi.fn(),
  pmremThrows: { value: false },
}));

vi.mock("three/addons/loaders/GLTFLoader.js", () => ({
  GLTFLoader: class {
    constructor(private manager: LoadingManager) {}
    setMeshoptDecoder = vi.fn();
    loadAsync(url: string) {
      return spies.loadAsync(url, this.manager);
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
      setSize = vi.fn();
      render = spies.render;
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
        return { texture: {}, dispose: spies.environmentDispose };
      }
      dispose = spies.pmremDispose;
    },
  };
});

const options = { still: false };
const container = () => document.createElement("div");

let disposeGeometry: ReturnType<typeof vi.spyOn>;
const newModel = () => {
  const geometry = new BoxGeometry();
  disposeGeometry = vi.spyOn(geometry, "dispose");
  const scene = new Group().add(new Mesh(geometry, new MeshBasicMaterial()));
  return { scene, scenes: [scene] };
};

beforeEach(() => {
  vi.clearAllMocks();
  spies.pmremThrows.value = false;
  spies.loadAsync.mockImplementation(async () => newModel());
  const gl = { getExtension: () => ({ loseContext: vi.fn() }) };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(gl as unknown as RenderingContext);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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

  it("disposes shared textures and closes each decoded bitmap once after cancellation", async () => {
    class Bitmap {
      close = vi.fn();
    }
    vi.stubGlobal("ImageBitmap", Bitmap);
    const bitmap = new Bitmap();
    const texture = new Texture(bitmap as unknown as ImageBitmap);
    const copy = texture.clone();
    const disposeTexture = vi.spyOn(texture, "dispose");
    const disposeCopy = vi.spyOn(copy, "dispose");
    const material = new MeshBasicMaterial({ map: texture, alphaMap: copy });
    const model = newModel();
    model.scene.add(new Mesh(new BoxGeometry(), material), new Mesh(new BoxGeometry(), material));
    spies.loadAsync.mockResolvedValue(model);
    await expect(startViewer(container(), "/m.glb", { ...options, signal: AbortSignal.abort() })).rejects.toMatchObject(
      {
        name: "AbortError",
      },
    );
    expect(disposeTexture).toHaveBeenCalledOnce();
    expect(disposeCopy).toHaveBeenCalledOnce();
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it("restricts subordinate resources to this site and permits embedded texture data", async () => {
    const embedded =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
    const { GLTFLoader } = await vi.importActual<typeof import("three/addons/loaders/GLTFLoader.js")>(
      "three/addons/loaders/GLTFLoader.js",
    );
    const bitmap = { width: 1, height: 1 };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap));
    const fetchResource = vi.spyOn(globalThis, "fetch");
    const blob = `blob:${window.location.origin}/embedded-texture`;
    spies.loadAsync.mockImplementation(async (_url: string, manager: LoadingManager) => {
      const document = {
        asset: { version: "2.0" },
        scenes: [{}],
        images: [{ uri: embedded }],
        textures: [{ source: 0 }],
        buffers: [{ byteLength: 4, uri: "https://assets.example/mesh.bin" }],
      };
      const { parser } = await new GLTFLoader(manager).parseAsync(JSON.stringify(document), "/blog/p/");
      const texture: Texture = await parser.getDependency("texture", 0);
      expect(texture.source.data).toBe(bitmap);
      expect(manager.resolveURL(blob)).toBe(blob);
      expect(manager.resolveURL("/blog/p/mesh.bin")).toBe(`${window.location.origin}/blog/p/mesh.bin`);
      return parser.getDependency("buffer", 0);
    });
    await expect(startViewer(container(), "/m.glb", options)).rejects.toThrow(
      "Model resources must be hosted on this site",
    );
    expect(fetchResource.mock.calls.map(([url]) => url)).toEqual([embedded]);
    expect(spies.rendererCreated).not.toHaveBeenCalled();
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
    vi.stubGlobal(
      "ResizeObserver",
      vi.fn(function () {
        throw new Error("observer failed");
      }),
    );
    await expect(startViewer(holder, "/m.glb", options)).rejects.toThrow();
    expect(spies.rendererCreated).toHaveBeenCalledTimes(1);
    expect(spies.rendererDispose).toHaveBeenCalledTimes(1);
    expect(holder.querySelector("canvas")).toBeNull();
    expect(spies.environmentDispose).toHaveBeenCalledOnce();
    expect(spies.pmremDispose).toHaveBeenCalledOnce();
    expect(disposeGeometry).toHaveBeenCalledTimes(1);
  });

  it("frees nothing it did not build when the model cannot be loaded", async () => {
    spies.loadAsync.mockRejectedValue(new Error("404"));
    await expect(startViewer(container(), "/m.glb", options)).rejects.toThrow("404");
    expect(spies.rendererCreated).not.toHaveBeenCalled();
  });
});

it("fits the model on a tall plate initially and on Home after a resize", async () => {
  const holder = container();
  let width = 60;
  Object.defineProperties(holder, {
    clientWidth: { get: () => width },
    clientHeight: { value: 600 },
  });
  let resize: () => void = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const viewer = await startViewer(holder, "/m.glb", { still: true });
  try {
    const camera = spies.render.mock.calls[0][1];
    const checkFit = () => {
      camera.updateMatrixWorld();
      for (const x of [-0.5, 0.5]) {
        for (const y of [-0.5, 0.5]) {
          for (const z of [-0.5, 0.5]) {
            const point = new Vector3(x, y, z).project(camera);
            expect(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z))).toBeLessThan(1);
          }
        }
      }
    };
    checkFit();
    width = 30;
    resize();
    const home = camera.position.clone();
    viewer.canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "+" }));
    expect(camera.position.distanceTo(home)).toBeGreaterThan(0.1);
    viewer.canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "Home" }));
    expect(camera.position.distanceTo(home)).toBeLessThan(1e-8);
    checkFit();
  } finally {
    viewer.dispose();
  }
});

it("allows page wheel scrolling after blur and pinch zoom from that same state", async () => {
  class Observer {
    observe = vi.fn();
    disconnect = vi.fn();
  }
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const holder = container();
  document.body.append(holder);
  const button = document.createElement("button");
  button.textContent = "Show picture";
  holder.append(button);
  const viewer = await startViewer(holder, "/m.glb", { still: true });
  try {
    const { canvas } = viewer;
    canvas.setPointerCapture = vi.fn();
    canvas.releasePointerCapture = vi.fn();
    canvas.focus();
    button.focus();
    const camera = spies.render.mock.calls[0][1];
    const distance = camera.position.length();
    const wheel = new WheelEvent("wheel", { deltaY: 100, cancelable: true });
    canvas.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false);
    expect(camera.position.length()).toBe(distance);

    const touch = (type: string, pointerId: number, clientX: number) =>
      canvas.dispatchEvent(new PointerEvent(type, { pointerType: "touch", pointerId, clientX, bubbles: true }));
    touch("pointerdown", 1, 20);
    touch("pointerdown", 2, 60);
    touch("pointermove", 2, 100);
    expect(camera.position.length()).toBeLessThan(distance);
    touch("pointerup", 2, 100);
    touch("pointerup", 1, 20);
  } finally {
    viewer.dispose();
    holder.remove();
  }
});
