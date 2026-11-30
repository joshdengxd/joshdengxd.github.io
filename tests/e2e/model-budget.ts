import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

// Verified in PR #100. Allow 20% growth, rounded down to whole bytes.
export const VIEWER_CHUNK_MAX_BYTES = 812_680;
export const VIEWER_CHUNK_MAX_GZIP_BYTES = 201_616;

const OUT = join(process.cwd(), "out");
const CHUNKS = join(OUT, "_next", "static", "chunks");

/** The chunk files that contain three.js (its renderer class), by file name. */
export function viewerChunks(): { name: string; bytes: number; gzip: number }[] {
  return readdirSync(CHUNKS)
    .filter((name) => name.endsWith(".js"))
    .flatMap((name) => {
      const data = readFileSync(join(CHUNKS, name));
      // Two names that only the viewer chunk holds, so a rename by the minifier or another chunk cannot fool the check.
      return data.includes("WebGLRenderer") || data.includes("GLTFLoader")
        ? [{ name, bytes: data.length, gzip: gzipSync(data).length }]
        : [];
    });
}
