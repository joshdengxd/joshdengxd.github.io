// The 3D viewer of a post figure (PRD-0002, ticket #96). Everything that needs three.js lives in this file, and this
// file is only ever loaded by a dynamic import from post-body.tsx after a reader presses "View in 3D", so no other page
// and no model page before the press carries it. Nothing is fetched from another site: three.js is bundled, and the
// lighting is a procedural environment (no image file).
import {
  Box3,
  Color,
  DirectionalLight,
  Mesh,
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
};

const HANDLED_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "_", "Home"];
const ROTATE_STEP = Math.PI / 12; // 15 degrees per key press
const ZOOM_STEP = 0.85;

function disposeObject(root: Object3D) {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    node.geometry.dispose();
    const materials: Material[] = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture) {
          value.dispose();
        }
      }
      material.dispose();
    }
  });
}

/** Loads the model and draws it into `container`. Rejects when WebGL is unavailable or the model cannot be loaded. */
export async function startViewer(container: HTMLElement, url: string, options: ViewerOptions): Promise<Viewer> {
  // Throws when the browser has no WebGL.
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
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
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.6;
  const sun = new DirectionalLight(0xffffff, 1);
  sun.position.set(3, 5, 4);
  scene.add(sun);

  let model: Object3D;
  try {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    model = (await loader.loadAsync(url)).scene;
  } catch (error) {
    environment.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  }
  scene.add(model);

  // Frame the whole model: the camera looks at its centre from a distance that fits its bounding sphere.
  const box = new Box3().setFromObject(model);
  const centre = box.getCenter(new Vector3());
  const radius = Math.max(box.getSize(new Vector3()).length() / 2, 1e-3);
  const camera = new PerspectiveCamera(35, 1, radius / 100, radius * 100);
  const distance = radius / Math.sin((camera.fov * Math.PI) / 360);
  const home = new Vector3(0.6, 0.35, 1).normalize().multiplyScalar(distance).add(centre);
  camera.position.copy(home);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(centre);
  controls.enablePan = false;
  controls.enableDamping = false; // no inertia: a stop, a key or Home takes effect at once, with nothing left over
  controls.minDistance = distance * 0.4;
  controls.maxDistance = distance * 3;
  controls.autoRotate = !options.still;
  controls.autoRotateSpeed = 1; // one turn a minute
  // The wheel zooms only while the viewer has focus, so scrolling the page over it still works. A touch gesture
  // focuses the canvas first, so a pinch zooms.
  controls.enableZoom = false;
  const onFocus = () => (controls.enableZoom = true);
  const onBlur = () => (controls.enableZoom = false);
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
    controls.update();
  };
  const zoom = (factor: number) => {
    const offset = camera.position.clone().sub(controls.target);
    const length = Math.min(Math.max(offset.length() * factor, controls.minDistance), controls.maxDistance);
    camera.position.copy(controls.target).add(offset.setLength(length));
    controls.update();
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
          camera.position.copy(home);
          controls.update();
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

  const resize = () => {
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  container.appendChild(canvas);
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);

  // Draw only while the viewer is on screen and the tab is visible.
  let visible = true;
  let frame = 0;
  const loop = () => {
    frame = requestAnimationFrame(loop);
    if (!visible || document.hidden) {
      return;
    }
    controls.update();
    renderer.render(scene, camera);
  };
  const intersection = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
  });
  intersection.observe(container);
  loop();

  let disposed = false;
  return {
    canvas,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersection.disconnect();
      canvas.removeEventListener("keydown", onKeyDown);
      canvas.removeEventListener("focus", onFocus);
      canvas.removeEventListener("blur", onBlur);
      controls.dispose();
      disposeObject(scene);
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
