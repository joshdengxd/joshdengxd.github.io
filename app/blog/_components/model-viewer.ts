// The 3D viewer of a post figure (PRD-0002, ticket #96). Everything that needs three.js lives in this file, and this
// file is only ever loaded by a dynamic import from post-body.tsx after a reader presses "View in 3D", so no other page
// and no model page before the press carries it. Nothing is fetched from another site: three.js is bundled, and the
// lighting is a procedural environment (no image file).
import {
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  LoadingManager,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Spherical,
  SRGBColorSpace,
  Texture,
  Vector3,
  WebGLRenderer,
  type Material,
  type Object3D,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export type Viewer = {
  /** The element that takes keyboard focus. */
  canvas: HTMLCanvasElement;
  /** Frees every GPU resource and removes the canvas. Safe to call twice. */
  dispose(): void;
};

export type ViewerOptions = {
  /** Without a slow automatic rotation (reduced motion). */
  still: boolean;
  /** If stopped during loading, discard the completed download before building the viewer. */
  signal?: AbortSignal;
};

const HANDLED_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "_", "Home"];
const ROTATE_STEP = Math.PI / 12; // 15 degrees per key press
const ZOOM_STEP = 0.85;

function disposeModel(scenes: Object3D[]) {
  const textures = new Set<Texture>();
  const bitmaps = new Set<ImageBitmap>();
  const materials = new Set<Material>();
  const geometries = new Set<BufferGeometry>();
  for (const scene of scenes) {
    scene.traverse((node) => {
      // Meshes, and also lines, points and instanced meshes: anything with a geometry.
      const part = node as Object3D & { geometry?: BufferGeometry; material?: Material | Material[] };
      if (part.geometry) {
        geometries.add(part.geometry);
      }
      for (const material of ([] as Material[]).concat(part.material ?? [])) {
        materials.add(material);
      }
    });
  }
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) {
        textures.add(value);
      }
    }
    material.dispose();
  }
  for (const texture of textures) {
    const image: unknown = texture.source.data;
    if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) {
      bitmaps.add(image);
    }
    texture.dispose();
  }
  for (const bitmap of bitmaps) {
    bitmap.close();
  }
  for (const geometry of geometries) {
    geometry.dispose();
  }
}

/** Loads the model and draws it into `container`. Rejects when WebGL is unavailable or the model cannot be loaded. */
export async function startViewer(container: HTMLElement, url: string, options: ViewerOptions): Promise<Viewer> {
  // No WebGL: fail before the model is fetched. The probe context is released at once.
  const probe = document.createElement("canvas");
  const gl = probe.getContext("webgl2");
  if (!gl) {
    throw new Error("WebGL is not available");
  }
  gl.getExtension("WEBGL_lose_context")?.loseContext();

  // The model is loaded before any WebGL context of ours exists, so a viewer stopped while it loads leaves nothing behind.
  const manager = new LoadingManager();
  manager.setURLModifier((resource) => {
    const resolved = new URL(resource, document.baseURI);
    // GLTFLoader uses local blob URLs for images embedded in binary buffer views.
    if (resolved.protocol !== "data:" && resolved.origin !== window.location.origin) {
      throw new Error("Model resources must be hosted on this site");
    }
    return resolved.href;
  });
  const loader = new GLTFLoader(manager);
  loader.setMeshoptDecoder(MeshoptDecoder);
  const { scene: model, scenes } = await loader.loadAsync(url);
  if (options.signal?.aborted) {
    disposeModel(scenes);
    throw new DOMException("The viewer was stopped while the model loaded", "AbortError");
  }
  const cleanup: (() => void)[] = [() => disposeModel(scenes)];
  const dispose = () => {
    while (cleanup.length) {
      cleanup.pop()?.();
    }
  };
  try {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    cleanup.push(() => {
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    });
    buildViewer(renderer, container, model, options, cleanup);
    return { canvas: renderer.domElement, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

function buildViewer(
  renderer: WebGLRenderer,
  container: HTMLElement,
  model: Object3D,
  options: ViewerOptions,
  cleanup: (() => void)[],
) {
  renderer.setClearColor(new Color(0xffffff), 0); // transparent: the plate of the figure shows through
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.touchAction = "none";
  canvas.tabIndex = 0;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  let environment;
  try {
    const room = new RoomEnvironment();
    try {
      environment = pmrem.fromScene(room, 0.04);
    } finally {
      room.dispose();
    }
  } finally {
    pmrem.dispose();
  }
  cleanup.push(() => environment.dispose());
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.6;
  const sun = new DirectionalLight(0xffffff, 1);
  sun.position.set(3, 5, 4);
  scene.add(sun);
  scene.add(model);

  // Frame the whole model: the camera looks at its centre from a distance that fits its bounding sphere.
  const box = new Box3().setFromObject(model);
  const centre = box.getCenter(new Vector3());
  const radius = Math.max(box.getSize(new Vector3()).length() / 2, 1e-3);
  const camera = new PerspectiveCamera(35, 1, radius / 100, radius * 100);
  const homeDirection = new Vector3(0.6, 0.35, 1).normalize();
  let distance = 1;
  camera.position.copy(homeDirection).add(centre);

  const controls = new OrbitControls(camera, canvas);
  cleanup.push(() => controls.dispose());
  controls.target.copy(centre);
  controls.enablePan = false;
  controls.enableDamping = false; // no inertia: a stop, a key or Home takes effect at once, with nothing left over
  controls.autoRotate = !options.still;
  controls.autoRotateSpeed = 1; // one turn a minute
  // The wheel zooms only while the viewer has focus, so scrolling the page over it still works. A touch gesture
  // focuses the canvas first, so a pinch zooms.
  controls.enableZoom = false;
  const onFocus = () => (controls.enableZoom = true);
  const onBlur = () => (controls.enableZoom = false);
  const focusOnTouch = (event: PointerEvent) => {
    if (event.pointerType === "touch") {
      canvas.focus({ preventScroll: true });
    }
  };
  canvas.addEventListener("pointerdown", focusOnTouch, true);
  canvas.addEventListener("focus", onFocus);
  canvas.addEventListener("blur", onBlur);
  const stopAutoRotate = () => (controls.autoRotate = false);
  controls.addEventListener("start", stopAutoRotate);

  const orbit = (azimuth: number, polar: number) => {
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new Spherical().setFromVector3(offset);
    spherical.theta += azimuth;
    spherical.phi = Math.min(Math.max(spherical.phi + polar, 0.05), Math.PI - 0.05);
    camera.position.copy(controls.target).add(offset.setFromSpherical(spherical));
    controls.update(0);
  };
  const zoom = (factor: number) => {
    const offset = camera.position.clone().sub(controls.target);
    const length = Math.min(Math.max(offset.length() * factor, controls.minDistance), controls.maxDistance);
    camera.position.copy(controls.target).add(offset.setLength(length));
    controls.update(0);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    // The slow rotation ends before the key acts, so the key's view is exactly what it says.
    if (HANDLED_KEYS.includes(event.key)) {
      stopAutoRotate();
    }
    const handled = (() => {
      switch (event.key) {
        case "ArrowLeft":
          return (orbit(-ROTATE_STEP, 0), true);
        case "ArrowRight":
          return (orbit(ROTATE_STEP, 0), true);
        case "ArrowUp":
          return (orbit(0, -ROTATE_STEP), true);
        case "ArrowDown":
          return (orbit(0, ROTATE_STEP), true);
        case "+":
        case "=":
          return (zoom(ZOOM_STEP), true);
        case "-":
        case "_":
          return (zoom(1 / ZOOM_STEP), true);
        case "Home":
          camera.position.copy(homeDirection).multiplyScalar(distance).add(centre);
          controls.update(0);
          return true;
        default:
          return false;
      }
    })();
    if (handled) {
      event.preventDefault();
    }
  };
  canvas.addEventListener("keydown", onKeyDown);
  cleanup.push(() => {
    canvas.removeEventListener("keydown", onKeyDown);
    canvas.removeEventListener("pointerdown", focusOnTouch, true);
    canvas.removeEventListener("focus", onFocus);
    canvas.removeEventListener("blur", onBlur);
  });

  const resize = () => {
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const verticalHalfFov = (camera.fov * Math.PI) / 360;
    const halfFov = Math.atan(Math.tan(verticalHalfFov) * Math.min(1, camera.aspect));
    const nextDistance = radius / Math.sin(halfFov);
    camera.position
      .sub(centre)
      .multiplyScalar(nextDistance / distance)
      .add(centre);
    distance = nextDistance;
    controls.minDistance = distance * 0.4;
    controls.maxDistance = distance * 3;
    camera.far = controls.maxDistance + 2 * radius;
    camera.updateProjectionMatrix();
  };
  container.appendChild(canvas);
  resize();
  const resizeObserver = new ResizeObserver(resize);
  cleanup.push(() => resizeObserver.disconnect());
  resizeObserver.observe(container);

  // Draw only while the viewer is on screen and the tab is visible.
  let visible = true;
  let frame = 0;
  let last = performance.now();
  const loop = () => {
    frame = requestAnimationFrame(loop);
    // The slow rotation follows the clock, not the frame rate, and does not jump after a pause.
    const now = performance.now();
    const seconds = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!visible || document.hidden) {
      return;
    }
    controls.update(seconds);
    renderer.render(scene, camera);
  };
  const intersection = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
  });
  cleanup.push(
    () => intersection.disconnect(),
    () => cancelAnimationFrame(frame),
  );
  intersection.observe(container);
  loop();
}
