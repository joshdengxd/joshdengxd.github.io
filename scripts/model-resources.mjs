// Embed glTF resources in one aligned GLB BIN chunk. Existing bufferView indices stay stable.
export const BIN_CHUNK = 0x004e4942;

const meshoptExtensions = ["EXT_meshopt_compression", "KHR_meshopt_compression"];

function implicitFallbacks(views, required) {
  const placeholders = new Set();
  const needsBytes = new Set();
  for (const view of views) {
    const key = meshoptExtensions.find((name) => view.extensions?.[name]);
    if (key) {
      needsBytes.add(view.extensions[key].buffer);
    }
    if (key && required.includes(key)) {
      placeholders.add(view.buffer);
    } else {
      needsBytes.add(view.buffer);
    }
  }
  for (const index of needsBytes) {
    placeholders.delete(index);
  }
  return placeholders;
}

function resource(uri, readLocal) {
  if (typeof uri !== "string" || !uri) {
    throw new Error("empty resource URI");
  }
  if (!/^data:/i.test(uri)) {
    if (!readLocal) {
      throw new Error("external resource requires a local file");
    }
    return readLocal(uri);
  }
  const comma = uri.indexOf(",");
  if (comma < 0) {
    throw new Error("invalid data URI");
  }
  const metadata = uri.slice(5, comma).split(";");
  const payload = uri.slice(comma + 1);
  let data;
  if (metadata.at(-1)?.toLowerCase() === "base64") {
    const encoded = decodeURIComponent(payload);
    if (!/^(?:[\da-z+/]{4})*(?:[\da-z+/]{2}==|[\da-z+/]{3}=)?$/i.test(encoded)) {
      throw new Error("invalid base64 data URI");
    }
    data = Buffer.from(encoded, "base64");
  } else {
    // Decode percent escapes as octets, including bytes that are not UTF-8.
    if (/%(?![a-f0-9]{2})/i.test(payload)) {
      throw new Error("invalid data URI escape");
    }
    data = Buffer.concat(
      (payload.match(/%[a-f0-9]{2}|[^%]+/gi) ?? []).map((part) =>
        part.startsWith("%") ? Buffer.from([parseInt(part.slice(1), 16)]) : Buffer.from(part),
      ),
    );
  }
  return { data, mimeType: metadata[0].toLowerCase() };
}

function imageMediaType(data) {
  if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return "image/png";
  }
  if (data[0] === 255 && data[1] === 216 && data[2] === 255) {
    return "image/jpeg";
  }
  if (data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
}

export function embedResources(json, original, chunks, readLocal, removed) {
  const buffers = json.buffers ?? [];
  const images = json.images ?? [];
  if (![...buffers, ...images].some((item) => item.uri !== undefined)) {
    return;
  }
  const parts = [];
  let size = 0;
  function append(data) {
    const offset = size;
    const padding = (4 - (data.length % 4)) % 4;
    parts.push(data, Buffer.alloc(padding));
    size += data.length + padding;
    return offset;
  }

  const binary = chunks.find((chunk) => chunk.type === BIN_CHUNK);
  const views = json.bufferViews ?? [];
  const placeholders = implicitFallbacks(views, json.extensionsRequired ?? []);
  const fallbackBuffers = [];
  const locations = buffers.map((buffer, index) => {
    let bytes;
    if (buffer.uri !== undefined) {
      bytes = resource(buffer.uri, readLocal).data;
      removed.push(`buffers[${index}].uri`);
    } else if (index === 0 && binary) {
      bytes = original.subarray(binary.start, binary.end);
    } else {
      // Meshopt may use a URI-less fallback buffer without any backing bytes.
      if (!placeholders.has(index) && !meshoptExtensions.some((key) => buffer.extensions?.[key]?.fallback)) {
        throw new Error("missing buffer resource");
      }
      fallbackBuffers.push(buffer);
      return { buffer: fallbackBuffers.length, byteOffset: 0 };
    }
    if (!Number.isSafeInteger(buffer.byteLength) || buffer.byteLength <= 0 || bytes.length < buffer.byteLength) {
      throw new Error("buffer resource is shorter than its declared length");
    }
    return { buffer: 0, byteOffset: append(bytes.subarray(0, buffer.byteLength)) };
  });
  function relocate(view) {
    const location = locations[view.buffer];
    if (!location) {
      throw new Error("unknown buffer index");
    }
    view.buffer = location.buffer;
    if (location.byteOffset) {
      view.byteOffset = location.byteOffset + (view.byteOffset ?? 0);
    }
  }
  for (const view of views) {
    relocate(view);
    for (const key of meshoptExtensions) {
      if (view.extensions?.[key]) {
        relocate(view.extensions[key]);
      }
    }
  }
  for (const [i, image] of images.entries()) {
    if (image.uri === undefined) {
      continue;
    }
    const { data, mimeType } = resource(image.uri, readLocal);
    image.mimeType ||= imageMediaType(data) ?? mimeType;
    if (!image.mimeType?.startsWith("image/") || !data.length) {
      throw new Error("image resource needs an image media type and bytes");
    }
    image.bufferView = views.length;
    views.push({ buffer: 0, byteOffset: append(data), byteLength: data.length });
    delete image.uri;
    removed.push(`images[${i}].uri`);
  }
  if (views.length) {
    json.bufferViews = views;
  }
  const first = locations[0]?.buffer === 0 ? buffers[0] : {};
  delete first.uri;
  json.buffers = [{ ...first, byteLength: size }, ...fallbackBuffers];
  return Buffer.concat(parts, size);
}
