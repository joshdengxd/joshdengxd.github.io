// Test helpers for 3D model files: a minimal valid .glb and a tiny .webp still picture.

/** A binary glTF (.glb, version 2) with the given JSON chunk and an optional binary chunk. */
export function buildGlb(json: object = { asset: { version: "2.0" } }, bin?: Buffer): Buffer {
  const pad = (data: Buffer, fill: number) => {
    const extra = (4 - (data.length % 4)) % 4;
    return extra === 0 ? data : Buffer.concat([data, Buffer.alloc(extra, fill)]);
  };
  const chunk = (type: number, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(data.length, 0);
    head.writeUInt32LE(type, 4);
    return Buffer.concat([head, data]);
  };
  const chunks = [chunk(0x4e4f534a, pad(Buffer.from(JSON.stringify(json)), 0x20))];
  if (bin) {
    chunks.push(chunk(0x004e4942, pad(bin, 0)));
  }
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([header, body]);
}

/** A 1x1 lossless WebP: enough for the size reader. */
export const WEBP = Buffer.from("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==", "base64");
