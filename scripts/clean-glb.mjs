import { randomUUID } from "node:crypto";
import {
  closeSync,
  lstatSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, extname, isAbsolute, join } from "node:path";
import { cleanGlb } from "./model-files.mjs";

const imageTypes = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ktx2": "image/ktx2",
  ".avif": "image/avif",
};

function localReader(root) {
  return (uri) => {
    const name = decodeURIComponent(uri);
    const segments = name.split("/");
    if (
      isAbsolute(name) ||
      /[?#]/.test(uri) ||
      /[:\\\u0000-\u001f]/.test(name) ||
      segments.some(
        (part) =>
          part === ".." ||
          (part.startsWith(".") && part !== ".") ||
          (/[ .]$/.test(part) && part !== ".") ||
          /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
      )
    ) {
      throw new Error("expected a relative model resource inside the model folder");
    }
    let path = root;
    for (const part of segments) {
      path = join(path, part);
      if (lstatSync(path).isSymbolicLink()) {
        throw new Error("resource must not follow a symbolic link");
      }
    }
    if (!lstatSync(path).isFile()) {
      throw new Error("resource is not a regular file");
    }
    return { data: readFileSync(path), mimeType: imageTypes[extname(name).toLowerCase()] };
  };
}

const [file, ...extra] = process.argv.slice(2);
try {
  if (!file || extra.length || !/\.glb$/i.test(file)) {
    throw new Error("usage: npm run glb:clean -- <file.glb>");
  }
  const info = lstatSync(file);
  if (!info.isFile()) {
    throw new Error("expected a regular .glb file");
  }
  const root = realpathSync(dirname(file));
  const result = cleanGlb(readFileSync(file), localReader(root));
  if (result.removed.length) {
    const temp = join(root, `.${basename(file)}.${randomUUID()}.tmp`);
    const descriptor = openSync(temp, "wx", info.mode);
    try {
      try {
        writeFileSync(descriptor, result.buffer);
      } finally {
        closeSync(descriptor);
      }
      renameSync(temp, file);
    } finally {
      try {
        unlinkSync(temp);
      } catch (error) {
        if (error.code !== "ENOENT") {
          throw error;
        }
      }
    }
  }
  console.log(result.removed.length ? `removed ${result.removed.join(", ")}` : "nothing to remove");
} catch (error) {
  console.error(`glb:clean: ${error.message}`);
  process.exitCode = 1;
}
