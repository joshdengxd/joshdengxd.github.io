// Writes the 3D model test fixture: a procedural teapot as a .glb and a still picture of it as a .webp, into
// tests/fixtures/post-images/blog-engine-fixture/ (never public/). Run once by hand; the results are committed.
//   node scripts/make-teapot-fixture.mjs
// The .glb has no generator, copyright or extras (the privacy check of ticket #97 passes it). The still picture is
// drawn in headless Chromium (a small painter's-algorithm renderer on a canvas), so no image library is needed.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "tests",
  "fixtures",
  "post-images",
  "blog-engine-fixture",
);

// --- geometry -------------------------------------------------------------------------------------------------------

/** A mesh as flat arrays; `vertex` returns the index of a new vertex. */
function newMesh() {
  return { positions: [], indices: [] };
}

/** A surface of revolution around the y axis from a profile of [radius, height] points. */
function lathe(mesh, profile, segments = 48) {
  const base = mesh.positions.length / 3;
  for (const [r, y] of profile) {
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      mesh.positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  }
  for (let p = 0; p < profile.length - 1; p++) {
    for (let s = 0; s < segments; s++) {
      const n = (s + 1) % segments;
      const a = base + p * segments + s;
      const b = base + p * segments + n;
      const c = base + (p + 1) * segments + s;
      const d = base + (p + 1) * segments + n;
      mesh.indices.push(a, c, b, b, c, d);
    }
  }
}

/** A tube along a path of [x, y, z] points; `radius(t)` gives the radius at t in 0..1. */
function tube(mesh, path, radius, sides = 20) {
  const base = mesh.positions.length / 3;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (v) => {
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l);
  };
  let side = [0, 0, 1];
  path.forEach((point, i) => {
    const tangent = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
    const up = norm(cross(tangent, side));
    side = norm(cross(up, tangent));
    const r = radius(i / (path.length - 1));
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const dx = Math.cos(a) * r;
      const dy = Math.sin(a) * r;
      mesh.positions.push(
        point[0] + side[0] * dx + up[0] * dy,
        point[1] + side[1] * dx + up[1] * dy,
        point[2] + side[2] * dx + up[2] * dy,
      );
    }
  });
  for (let p = 0; p < path.length - 1; p++) {
    for (let s = 0; s < sides; s++) {
      const n = (s + 1) % sides;
      const a = base + p * sides + s;
      const b = base + p * sides + n;
      const c = base + (p + 1) * sides + s;
      const d = base + (p + 1) * sides + n;
      mesh.indices.push(a, b, c, b, d, c);
    }
  }
}

function sphere(mesh, center, radius) {
  const profile = [];
  for (let i = 0; i <= 12; i++) {
    const t = (i / 12) * Math.PI;
    profile.push([Math.sin(t) * radius, center[1] - Math.cos(t) * radius]);
  }
  lathe(mesh, profile, 24);
}

function buildTeapot() {
  const mesh = newMesh();
  // body and lid, as one profile each
  lathe(mesh, [
    [0.01, 0.0],
    [0.8, 0.0],
    [1.05, 0.12],
    [1.25, 0.5],
    [1.28, 0.9],
    [1.12, 1.3],
    [0.85, 1.5],
    [0.7, 1.55],
  ]);
  lathe(mesh, [
    [0.72, 1.55],
    [0.62, 1.72],
    [0.3, 1.88],
    [0.01, 1.92],
  ]);
  sphere(mesh, [0, 2.0, 0], 0.13);
  // spout: from the body out and up
  const spout = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    spout.push([1.0 + t * 1.15, 0.45 + t * 1.0 + 0.25 * Math.sin(t * Math.PI) * -1, 0]);
  }
  tube(mesh, spout, (t) => 0.3 - t * 0.17);
  // handle: a loop on the other side
  const handle = [];
  for (let i = 0; i <= 18; i++) {
    const a = -Math.PI / 2 + (i / 18) * Math.PI;
    handle.push([-1.2 - Math.cos(a) * 0.75, 0.85 + Math.sin(a) * 0.55, 0]);
  }
  tube(mesh, handle, () => 0.11, 14);
  return mesh;
}

/** Smooth vertex normals from the faces. */
function normalsOf(mesh) {
  const n = new Float32Array(mesh.positions.length);
  const p = mesh.positions;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const [a, b, c] = [mesh.indices[i] * 3, mesh.indices[i + 1] * 3, mesh.indices[i + 2] * 3];
    const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
    const v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const k of [a, b, c]) {
      n[k] += f[0];
      n[k + 1] += f[1];
      n[k + 2] += f[2];
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
  return n;
}

// --- .glb -----------------------------------------------------------------------------------------------------------

function toGlb(mesh) {
  const positions = new Float32Array(mesh.positions);
  const normals = normalsOf(mesh);
  const indices = new Uint16Array(mesh.indices);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i + k]);
      max[k] = Math.max(max[k], positions[i + k]);
    }
  }
  const pad4 = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
  const parts = [
    pad4(Buffer.from(positions.buffer)),
    pad4(Buffer.from(normals.buffer)),
    pad4(Buffer.from(indices.buffer)),
  ];
  const offsets = [0, parts[0].length, parts[0].length + parts[1].length];
  const bin = Buffer.concat(parts);
  const json = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: "Teapot" }],
    meshes: [{ name: "Teapot", primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [
      {
        name: "Glaze",
        pbrMetallicRoughness: { baseColorFactor: [0.27, 0.45, 0.68, 1], metallicFactor: 0, roughnessFactor: 0.35 },
      },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: "VEC3", min, max },
      { bufferView: 1, componentType: 5126, count: normals.length / 3, type: "VEC3" },
      { bufferView: 2, componentType: 5123, count: indices.length, type: "SCALAR" },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: offsets[0], byteLength: positions.byteLength, target: 34962 },
      { buffer: 0, byteOffset: offsets[1], byteLength: normals.byteLength, target: 34962 },
      { buffer: 0, byteOffset: offsets[2], byteLength: indices.byteLength, target: 34963 },
    ],
    buffers: [{ byteLength: bin.length }],
  };
  const jsonChunk = Buffer.from(JSON.stringify(json));
  const jsonPadded = Buffer.concat([jsonChunk, Buffer.alloc((4 - (jsonChunk.length % 4)) % 4, 0x20)]);
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(data.length, 0);
    head.writeUInt32LE(type, 4);
    return Buffer.concat([head, data]);
  };
  const body = Buffer.concat([chunk(0x4e4f534a, jsonPadded), chunk(0x004e4942, bin)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([header, body]);
}

// --- still picture --------------------------------------------------------------------------------------------------

async function renderStill(mesh) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const dataUrl = await page.evaluate(
      ({ positions, indices }) => {
        const W = 640;
        const H = 480;
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#efeeea"; // the plate colour of a post figure
        ctx.fillRect(0, 0, W, H);
        const yaw = 0.6;
        const pitch = -0.3;
        const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
        const view = (i) => {
          const [x, y, z] = [positions[i], positions[i + 1] - 1.0, positions[i + 2]];
          const x1 = x * cy + z * sy;
          const z1 = -x * sy + z * cy;
          const y2 = y * cp - z1 * sp;
          const z2 = y * sp + z1 * cp;
          return [x1, y2, z2];
        };
        const scale = 112;
        const tris = [];
        for (let t = 0; t < indices.length; t += 3) {
          const v = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3].map(view);
          const u = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]];
          const w = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
          let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
          const l = Math.hypot(...n) || 1;
          n = n.map((q) => q / l);
          if (n[2] < 0) {
            n = n.map((q) => -q); // two-sided
          }
          const depth = (v[0][2] + v[1][2] + v[2][2]) / 3;
          const light = Math.max(0, n[0] * -0.4 + n[1] * 0.6 + n[2] * 0.7);
          tris.push({ v, depth, light });
        }
        tris.sort((a, b) => b.depth - a.depth);
        for (const { v, light } of tris) {
          const k = 0.35 + 0.65 * Math.min(1, light);
          ctx.fillStyle = `rgb(${Math.round(69 * k + 30 * (1 - k) * 0)}, ${Math.round(115 * k)}, ${Math.round(173 * k)})`;
          ctx.strokeStyle = ctx.fillStyle;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(W / 2 + v[0][0] * scale, H / 2 + 20 - v[0][1] * scale);
          ctx.lineTo(W / 2 + v[1][0] * scale, H / 2 + 20 - v[1][1] * scale);
          ctx.lineTo(W / 2 + v[2][0] * scale, H / 2 + 20 - v[2][1] * scale);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        return canvas.toDataURL("image/webp", 0.92);
      },
      { positions: mesh.positions, indices: mesh.indices },
    );
    return Buffer.from(dataUrl.split(",")[1], "base64");
  } finally {
    await browser.close();
  }
}

const mesh = buildTeapot();
mkdirSync(OUT, { recursive: true });
const glb = toGlb(mesh);
writeFileSync(join(OUT, "teapot.glb"), glb);
const still = await renderStill(mesh);
writeFileSync(join(OUT, "teapot.webp"), still);
console.log(`teapot.glb ${glb.length} bytes, teapot.webp ${still.length} bytes, ${mesh.indices.length / 3} triangles`);
