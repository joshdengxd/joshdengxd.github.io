import { BIN_CHUNK, embedResources } from "./model-resources.mjs";
// Reading and cleaning the files behind a 3D model in a post (PRD-0002, ticket #97). Plain ESM with no dependencies, so
// the build (lib/posts/markdown.ts), the unit tests and the command `npm run glb:clean` all use the same code.
//   - parseGlb: the JSON chunk of a binary glTF (.glb, version 2).
//   - findGlbMetadata: what a .glb says about its maker or the maker's files, which must not be published.
//   - cleanGlb: the same file without those fields (the command's work).
//   - findWebpMetadata: EXIF or XMP blocks in a still picture.

export const MODEL_MAX_BYTES = 5 * 1024 * 1024;

const GLB_MAGIC = 0x46546c67; // "glTF"
const JSON_CHUNK = 0x4e4f534a; // "JSON"

// A name that looks like a file name or a path on someone's disk, not a name for a part of the model.
const FILE_EXTENSION =
  /\.(png|jpe?g|webp|ktx2|avif|svg|gif|tga|bmp|tiff?|exr|hdr|psd|kra|blend\d*|fbx|obj|gltf|glb|glbin|glbuf|bin|dae|3ds|stl|ply|usd[acz]?|max|mb|ma|zprj|zpac|avt|spp|sbsar|ztn)$/i;
const PATH_LIKE = /[\\/]|^[a-z]:/i;
const XMP_EXTENSION = "KHR_xmp_json_ld"; // the standard place for author and tool metadata in a glTF

/** @param {unknown} name */
export function isFileLikeName(name) {
  return typeof name === "string" && (PATH_LIKE.test(name) || FILE_EXTENSION.test(name));
}

/**
 * Splits a .glb into its parts. Throws an Error when it is not a binary glTF version 2.
 * @param {Buffer} buffer
 */
export function parseGlb(buffer) {
  if (buffer.length < 20 || buffer.readUInt32LE(0) !== GLB_MAGIC || buffer.readUInt32LE(4) !== 2) {
    throw new Error("not a .glb file (version 2)");
  }
  if (buffer.readUInt32LE(8) !== buffer.length) {
    throw new Error("the length in the header differs from the file size");
  }
  const chunks = [];
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + length > buffer.length) {
      throw new Error("a chunk runs past the end of the file");
    }
    if (length % 4) {
      throw new Error("unaligned .glb chunk");
    }
    chunks.push({ type, start, end: start + length });
    offset = start + length;
  }
  if (offset !== buffer.length) {
    throw new Error("incomplete .glb chunk");
  }
  const first = chunks[0];
  if (!first || first.type !== JSON_CHUNK) {
    throw new Error("the first chunk is not JSON");
  }
  let json;
  try {
    json = JSON.parse(buffer.subarray(first.start, first.end).toString("utf8"));
  } catch {
    throw new Error("the JSON chunk cannot be read");
  }
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new Error("the JSON chunk is not an object");
  }
  return { json, chunks };
}

/**
 * What must not be published: [field, why] for each problem.
 * @param {Record<string, any>} json
 * @returns {{ field: string; what: string }[]}
 */
export function findGlbMetadata(json) {
  const found = [];
  const asset = json.asset ?? {};
  if (typeof asset.generator === "string" && asset.generator !== "") {
    found.push({ field: "asset.generator", what: "names the tool that made the file" });
  }
  if (typeof asset.copyright === "string" && asset.copyright !== "") {
    found.push({ field: "asset.copyright", what: "holds a copyright or author line" });
  }
  for (const list of ["extensionsUsed", "extensionsRequired"]) {
    if (Array.isArray(json[list]) && json[list].includes(XMP_EXTENSION)) {
      found.push({ field: list, what: `lists ${XMP_EXTENSION}, which carries author and tool metadata` });
    }
  }
  const walk = (value, path) => {
    if (Array.isArray(value)) {
      value.forEach((item, i) => walk(item, `${path}[${i}]`));
    } else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (key === "name" && isFileLikeName(child)) {
          found.push({ field: path ? `${path}.name` : "name", what: "looks like a file name or path" });
        } else if (key === "extras") {
          found.push({ field: `${path}.extras`.replace(/^\./, ""), what: "holds extra data from the tool" });
        } else if (key === XMP_EXTENSION) {
          found.push({ field: `${path}.${key}`.replace(/^\./, ""), what: "holds XMP metadata (author, tool)" });
        } else {
          walk(child, path ? `${path}.${key}` : key);
        }
      }
    }
  };
  walk(json, "");
  for (const kind of ["buffers", "images"]) {
    (json[kind] ?? []).forEach((item, i) => {
      if (item && typeof item === "object" && item.uri !== undefined) {
        found.push({ field: `${kind}[${i}].uri`, what: "references resource bytes by URI" });
      }
    });
  }
  return found;
}

/** Removes publishing metadata. Resource URIs are embedded separately. */
function cleanJson(json) {
  const removed = [];
  if (json.asset) {
    for (const key of ["generator", "copyright"]) {
      if (json.asset[key] !== undefined && json.asset[key] !== "") {
        Reflect.deleteProperty(json.asset, key);
        removed.push(`asset.${key}`);
      }
    }
  }
  const walk = (value, path) => {
    if (Array.isArray(value)) {
      value.forEach((item, i) => walk(item, `${path}[${i}]`));
    } else if (value && typeof value === "object") {
      const hadXmp = Object.hasOwn(value.extensions ?? {}, XMP_EXTENSION);
      for (const key of Object.keys(value)) {
        if (key === "extras" || key === XMP_EXTENSION || (key === "name" && isFileLikeName(value[key]))) {
          Reflect.deleteProperty(value, key);
          removed.push(`${path}.${key}`.replace(/^\./, ""));
        } else {
          walk(value[key], path ? `${path}.${key}` : key);
        }
      }
      // An `extensions` object that the removal emptied goes too.
      if (hadXmp && Object.keys(value.extensions).length === 0) {
        Reflect.deleteProperty(value, "extensions");
      }
    }
  };
  walk(json, "");
  for (const list of ["extensionsUsed", "extensionsRequired"]) {
    if (Array.isArray(json[list]) && json[list].includes(XMP_EXTENSION)) {
      json[list] = json[list].filter((name) => name !== XMP_EXTENSION);
      removed.push(list);
      if (json[list].length === 0) {
        Reflect.deleteProperty(json, list);
      }
    }
  }
  return removed;
}

function checkModelSize(bytes) {
  if (bytes > MODEL_MAX_BYTES) {
    throw new Error(`cleaned model is ${bytes} bytes; a model may be at most ${MODEL_MAX_BYTES / 1024 / 1024} MiB`);
  }
}

export function cleanGlb(buffer, readLocal) {
  const { json, chunks } = parseGlb(buffer);
  const removed = cleanJson(json);
  const embedded = embedResources(json, buffer, chunks, readLocal, removed);
  if (removed.length === 0) {
    checkModelSize(buffer.length);
    return { buffer, removed };
  }
  const text = Buffer.from(JSON.stringify(json), "utf8");
  const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const parts = [];
  const head = Buffer.alloc(8);
  head.writeUInt32LE(padded.length, 0);
  head.writeUInt32LE(JSON_CHUNK, 4);
  parts.push(head, padded);
  if (embedded) {
    const binHead = Buffer.alloc(8);
    binHead.writeUInt32LE(embedded.length);
    binHead.writeUInt32LE(BIN_CHUNK, 4);
    parts.push(binHead, embedded);
  }
  for (const chunk of chunks.slice(1)) {
    if (embedded && chunk.type === BIN_CHUNK) {
      continue;
    }
    parts.push(buffer.subarray(chunk.start - 8, chunk.end));
  }
  const header = Buffer.alloc(12);
  const length = parts.reduce((total, part) => total + part.length, header.length);
  checkModelSize(length);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(length, 8);
  return { buffer: Buffer.concat([header, ...parts], length), removed };
}

/**
 * The metadata blocks of a WebP still picture that carry a camera, a place or an author: EXIF and XMP. A colour profile
 * (ICCP) is allowed. Returns [] for a file that is not a RIFF WebP.
 * @param {Buffer} buffer
 * @returns {string[]}
 */
export function findWebpMetadata(buffer) {
  if (buffer.length < 12 || buffer.toString("latin1", 0, 4) !== "RIFF" || buffer.toString("latin1", 8, 12) !== "WEBP") {
    return [];
  }
  const found = [];
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const tag = buffer.toString("latin1", offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    if (tag === "EXIF") {
      found.push("EXIF");
    } else if (tag === "XMP ") {
      found.push("XMP");
    }
    offset += 8 + size + (size % 2);
  }
  return found;
}
