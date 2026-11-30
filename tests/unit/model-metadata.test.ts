import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ImageError, MODEL_MAX_BYTES, renderMarkdown, type ImageContext } from "@/lib/posts/markdown";
import { cleanGlb, findGlbMetadata, findWebpMetadata, isFileLikeName, parseGlb } from "@/scripts/model-files.mjs";
import { buildGlb, WEBP } from "./glb";

const CLEAN = { asset: { version: "2.0" }, nodes: [{ name: "Teapot", mesh: 0 }], meshes: [{ name: "Body" }] };

/** The WebP with one more RIFF chunk (EXIF, XMP or ICCP) after the image data. */
function webpWith(tag: string): Buffer {
  const chunk = Buffer.concat([Buffer.from(tag, "latin1"), Buffer.from([4, 0, 0, 0]), Buffer.from("data")]);
  const all = Buffer.concat([WEBP, chunk]);
  all.writeUInt32LE(all.length - 8, 4);
  return all;
}

describe("the privacy check for model files (ticket #97)", () => {
  describe("findGlbMetadata", () => {
    it("passes ordinary names and the minimal asset", () => {
      expect(findGlbMetadata(CLEAN)).toEqual([]);
      expect(findGlbMetadata({ asset: { version: "2.0", generator: "" }, nodes: [{ name: "Handle.001" }] })).toEqual(
        [],
      );
    });

    it.each([
      ["the generator", { asset: { version: "2.0", generator: "Khronos glTF Blender I/O v4.2.1" } }, "asset.generator"],
      ["the copyright", { asset: { version: "2.0", copyright: "(c) Someone" } }, "asset.copyright"],
      ["extras on the asset", { asset: { version: "2.0", extras: { author: "x" } } }, "asset.extras"],
      ["extras on a node", { asset: { version: "2.0" }, nodes: [{ extras: { a: 1 } }] }, "nodes[0].extras"],
      ["extras on a material", { asset: { version: "2.0" }, materials: [{ extras: {} }] }, "materials[0].extras"],
      ["a buffer uri", { asset: { version: "2.0" }, buffers: [{ byteLength: 1, uri: "a.bin" }] }, "buffers[0].uri"],
      ["an image uri", { asset: { version: "2.0" }, images: [{ uri: "wood.png" }] }, "images[0].uri"],
      [
        "the XMP extension in the list of extensions",
        { asset: { version: "2.0" }, extensionsUsed: ["KHR_xmp_json_ld"] },
        "extensionsUsed",
      ],
      [
        "XMP data on the asset",
        { asset: { version: "2.0", extensions: { KHR_xmp_json_ld: { packet: 0 } } } },
        "asset.extensions.KHR_xmp_json_ld",
      ],
      ["a file name as a name", { asset: { version: "2.0" }, images: [{ name: "wood_albedo.png" }] }, "images[0].name"],
      [
        "a path as a name",
        { asset: { version: "2.0" }, materials: [{ name: "C:\\Users\\me\\wood" }] },
        "materials[0].name",
      ],
      [
        "a unix path as a name",
        { asset: { version: "2.0" }, meshes: [{ name: "/home/me/work/teapot" }] },
        "meshes[0].name",
      ],
      ["a source file as a name", { asset: { version: "2.0" }, scenes: [{ name: "teapot.blend" }] }, "scenes[0].name"],
    ])("finds %s", (_name, json, field) => {
      expect(findGlbMetadata(json).map((f: { field: string }) => f.field)).toContain(field);
    });

    it("tells file-like names from ordinary ones", () => {
      for (const name of ["Teapot", "Lid", "Material.001", "Cube 2", "v1.2 body"]) {
        expect(isFileLikeName(name)).toBe(false);
      }
      for (const name of [
        "a.png",
        "b.JPG",
        "scene.blend1",
        "x/y",
        "x\\y",
        "D:\\work",
        "model.FBX",
        "D:source",
        "L:Arm",
      ]) {
        expect(isFileLikeName(name)).toBe(true);
      }
    });
  });

  describe("findWebpMetadata", () => {
    it("finds EXIF and XMP and allows a colour profile", () => {
      expect(findWebpMetadata(WEBP)).toEqual([]);
      expect(findWebpMetadata(webpWith("EXIF"))).toEqual(["EXIF"]);
      expect(findWebpMetadata(webpWith("XMP "))).toEqual(["XMP"]);
      expect(findWebpMetadata(webpWith("ICCP"))).toEqual([]);
      expect(findWebpMetadata(Buffer.from("not a webp at all"))).toEqual([]);
    });
  });

  describe("in a post", () => {
    let root: string;
    let ctx: ImageContext;
    beforeAll(() => {
      root = mkdtempSync(join(tmpdir(), "model-privacy-"));
      const dir = join(root, "public", "blog", "my-post");
      mkdirSync(dir, { recursive: true });
      const put = (name: string, data: Buffer) => writeFileSync(join(dir, name), data);
      put("ok.glb", buildGlb(CLEAN));
      put("ok.webp", WEBP);
      put("tool.glb", buildGlb({ asset: { version: "2.0", generator: "Blender 4.2" } }));
      put("tool.webp", WEBP);
      put("extras.glb", buildGlb({ asset: { version: "2.0" }, nodes: [{ extras: { a: 1 } }] }));
      put("extras.webp", WEBP);
      put("named.glb", buildGlb({ asset: { version: "2.0" }, images: [{ name: "D:source" }] }));
      put("named.webp", WEBP);
      put("uri.glb", buildGlb({ asset: { version: "2.0" }, buffers: [{ byteLength: 1, uri: "a.bin" }] }));
      put("uri.webp", WEBP);
      put(
        "mixed.glb",
        buildGlb({
          asset: { version: "2.0", generator: "Blender 4.2" },
          buffers: [{ byteLength: 1, uri: "a.bin" }],
        }),
      );
      put("mixed.webp", WEBP);
      put("xmp.glb", buildGlb(CLEAN));
      put("xmp.webp", webpWith("XMP "));
      put("exif.glb", buildGlb(CLEAN));
      put("exif.webp", webpWith("EXIF"));
      put("renamed.glb", buildGlb(CLEAN));
      put("renamed.webp", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"></svg>'));
      put("icc.glb", buildGlb(CLEAN));
      put("icc.webp", webpWith("ICCP"));
      // A .glb with the right header and length whose JSON part is not JSON, and one that is cut short.
      const brokenJson = Buffer.from(buildGlb(CLEAN));
      brokenJson.write("xx", 20, "latin1");
      put("broken-json.glb", brokenJson);
      put("broken-json.webp", WEBP);
      put("broken.glb", buildGlb(CLEAN).subarray(0, 20));
      ctx = { slug: "my-post", dir, label: "public/blog/my-post/" };
    });
    afterAll(() => rmSync(root, { recursive: true, force: true }));

    const failure = async (markdown: string) => {
      try {
        await renderMarkdown(markdown, ctx);
      } catch (error) {
        return error as ImageError;
      }
      throw new Error("expected the model to fail");
    };

    it("builds a model without metadata, and a still picture with only a colour profile", async () => {
      expect(await renderMarkdown("![A model](ok.glb)", ctx)).toContain('data-model="/blog/my-post/ok.glb"');
      expect(await renderMarkdown("![A model](icc.glb)", ctx)).toContain("<figure");
    });

    it("fails with the field, why and the command that cleans it", async () => {
      const tool = await failure("![A model](tool.glb)");
      expect(tool).toBeInstanceOf(ImageError);
      expect(tool.line).toBe(1);
      expect(tool.message).toContain('the model "tool.glb" has metadata that must not be published');
      expect(tool.message).toContain("asset.generator names the tool that made the file");
      expect(tool.message).toContain("npm run glb:clean -- <authoring-folder>/tool.glb");
      expect((await failure("![A model](extras.glb)")).message).toContain("nodes[0].extras");
      const mixed = await failure("![A model](mixed.glb)");
      expect(mixed.message).toContain("asset.generator names the tool");
      expect(mixed.message).toContain("buffers[0].uri references resource bytes by URI");
      expect(mixed.message).toContain("npm run glb:clean -- <authoring-folder>/mixed.glb");
      const uri = await failure("![A model](uri.glb)");
      expect(uri.message).toContain("buffers[0].uri references resource bytes by URI");
      expect(uri.message).toContain("npm run glb:clean");
      expect((await failure("![A model](named.glb)")).message).toContain(
        "images[0].name looks like a file name or path",
      );
    });

    it("rejects a readable image renamed to .webp as a model still", async () => {
      const error = await failure("Intro\n\n![A model](renamed.glb)");
      expect(error.line).toBe(3);
      expect(error.message).toBe('the still picture "renamed.webp" must be exported as WebP without metadata');
    });

    it("fails for a still picture with EXIF, and for a .glb whose JSON cannot be read", async () => {
      expect((await failure("![A model](xmp.glb)")).message).toContain("XMP metadata");
      expect((await failure("![A model](exif.glb)")).message).toBe(
        'the still picture "exif.webp" has EXIF metadata; export it again without metadata',
      );
      expect((await failure("![A model](broken.glb)")).message).toMatch(/not a valid \.glb file \(version 2\)/);
      expect((await failure("![A model](broken-json.glb)")).message).toMatch(/not a valid/);
    });
  });

  describe("glb:clean", () => {
    const dirty = {
      asset: { version: "2.0", generator: "Khronos glTF Blender I/O", copyright: "Me", extras: { a: 1 } },
      scene: 0,
      scenes: [{ nodes: [0], name: "Scene", extras: { k: "v" } }],
      nodes: [{ mesh: 0, name: "Teapot", extras: {} }],
      meshes: [{ name: "Body", primitives: [] }],
      images: [{ name: "wood.png", bufferView: 0, mimeType: "image/png" }],
      buffers: [{ byteLength: 4 }],
    };
    const bin = Buffer.from([1, 2, 3, 4]);

    it("removes the fields, keeps everything else and the binary part, and the result passes the check", () => {
      const original = buildGlb(dirty, bin);
      const { buffer, removed } = cleanGlb(original);
      expect(removed).toEqual(
        expect.arrayContaining([
          "asset.generator",
          "asset.copyright",
          "asset.extras",
          "scenes[0].extras",
          "nodes[0].extras",
          "images[0].name",
        ]),
      );
      const { json, chunks } = parseGlb(buffer);
      expect(findGlbMetadata(json)).toEqual([]);
      expect(json.asset).toEqual({ version: "2.0" });
      expect(json.nodes).toEqual([{ mesh: 0, name: "Teapot" }]);
      expect(json.meshes).toEqual(dirty.meshes);
      expect(json.images).toEqual([{ bufferView: 0, mimeType: "image/png" }]);
      expect(chunks).toHaveLength(2);
      expect(buffer.subarray(chunks[1].start, chunks[1].start + 4)).toEqual(bin);
      expect(buffer.length % 4).toBe(0);
    });

    it.each([
      "Albedo.ktx2",
      "Backdrop.AVIF",
      "Geometry.bin",
      "Geometry.glbin",
      "Geometry.GLBUF",
      "Author-Source.SVG",
      "Author-Source.usdc",
    ])("rejects and cleans the resource name %s", (name) => {
      const json = { ...CLEAN, nodes: [{ name, mesh: 0 }] };
      expect(findGlbMetadata(json).map((entry) => entry.field)).toEqual(["nodes[0].name"]);
      const { buffer, removed } = cleanGlb(buildGlb(json));
      expect(removed).toEqual(["nodes[0].name"]);
      expect(parseGlb(buffer).json).toEqual({ ...json, nodes: [{ mesh: 0 }] });
    });

    it("removes the XMP extension, the entries that name it and an extensions object it empties", () => {
      const withXmp = buildGlb({
        asset: { version: "2.0", extensions: { KHR_xmp_json_ld: { packet: 0 } } },
        extensions: { KHR_xmp_json_ld: { packets: [{ "dc:creator": "me" }] }, KHR_materials_unlit: {} },
        extensionsUsed: ["KHR_xmp_json_ld", "KHR_materials_unlit"],
      });
      const { buffer, removed } = cleanGlb(withXmp);
      const { json } = parseGlb(buffer);
      expect(removed).toEqual(
        expect.arrayContaining(["asset.extensions.KHR_xmp_json_ld", "extensions.KHR_xmp_json_ld", "extensionsUsed"]),
      );
      expect(json.asset).toEqual({ version: "2.0" }); // the emptied extensions object is gone too
      expect(json.extensions).toEqual({ KHR_materials_unlit: {} });
      expect(json.extensionsUsed).toEqual(["KHR_materials_unlit"]);
      expect(findGlbMetadata(json)).toEqual([]);
    });

    it.each(["EXT_meshopt_compression", "KHR_meshopt_compression"])("relocates unmarked %s fallback views", (key) => {
      // Attribute stream v0: header, twelve zero-delta groups and a zero baseline.
      const encoded = Buffer.concat([Buffer.from([0xa0]), Buffer.alloc(12 + 32)]);
      const compressed = { buffer: 1, byteLength: encoded.length, byteStride: 12, count: 3, mode: "ATTRIBUTES" };
      const placeholder = { byteLength: 40 };
      const fallback = { buffer: 2, byteOffset: 4, byteLength: 36, extensions: { [key]: compressed } };
      const input = {
        asset: { version: "2.0" },
        extensionsUsed: [key],
        extensionsRequired: [key],
        buffers: [
          { byteLength: bin.length },
          { byteLength: encoded.length, uri: `data:application/octet-stream;base64,${encoded.toString("base64")}` },
          placeholder,
        ],
        bufferViews: [{ buffer: 0, byteLength: bin.length }, fallback],
      };
      const { buffer } = cleanGlb(buildGlb(input, bin));
      const { json, chunks } = parseGlb(buffer);
      expect(json.buffers).toEqual([{ byteLength: 52 }, placeholder]);
      expect(json.bufferViews).toEqual([
        input.bufferViews[0],
        { ...fallback, buffer: 1, extensions: { [key]: { ...compressed, buffer: 0, byteOffset: bin.length } } },
      ]);
      const start = chunks[1].start + bin.length;
      expect(buffer.subarray(start, start + encoded.length)).toEqual(encoded);

      expect(() => cleanGlb(buildGlb({ ...input, extensionsRequired: [] }, bin))).toThrow("missing buffer resource");
      const shared = { ...input, bufferViews: [...input.bufferViews, { buffer: 2, byteLength: 4 }] };
      expect(() => cleanGlb(buildGlb(shared, bin))).toThrow("missing buffer resource");
    });

    describe("the command", () => {
      let dir: string;
      beforeAll(() => {
        dir = mkdtempSync(join(tmpdir(), "glb-clean-"));
      });
      afterAll(() => rmSync(dir, { recursive: true, force: true }));
      const run = (...args: string[]) =>
        spawnSync(process.execPath, [join(process.cwd(), "scripts", "clean-glb.mjs"), ...args], { encoding: "utf8" });

      it("rewrites only the file it is given, in place", () => {
        const target = join(dir, "dirty.glb");
        const other = join(dir, "other.glb");
        writeFileSync(target, buildGlb(dirty, bin));
        writeFileSync(other, buildGlb(dirty, bin));
        const result = run(target);
        expect(result.status).toBe(0);
        expect(result.stdout).toContain("removed asset.generator");
        expect(findGlbMetadata(parseGlb(readFileSync(target)).json)).toEqual([]);
        expect(readFileSync(other).equals(buildGlb(dirty, bin))).toBe(true);
        expect(run(target).stdout).toContain("nothing to remove");
      });

      it("accepts exactly 5 MiB and preserves the source when embedding exceeds the limit", () => {
        const target = join(dir, "boundary.glb");
        const uri = "boundary.bin";
        // Both boundary values have seven digits, so the padded JSON length stays constant.
        const overhead = buildGlb(
          { asset: { version: "2.0" }, buffers: [{ byteLength: MODEL_MAX_BYTES }] },
          Buffer.alloc(0),
        ).length;
        const capacity = MODEL_MAX_BYTES - overhead;
        const source = (byteLength: number) => buildGlb({ asset: { version: "2.0" }, buffers: [{ uri, byteLength }] });
        writeFileSync(join(dir, uri), Buffer.alloc(capacity + 1));
        writeFileSync(target, source(capacity));
        expect(run(target).status).toBe(0);
        expect(readFileSync(target)).toHaveLength(MODEL_MAX_BYTES);

        const original = source(capacity + 1);
        writeFileSync(target, original);
        const result = run(target);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(`${MODEL_MAX_BYTES + 4} bytes`);
        expect(readFileSync(target)).toEqual(original);
      });

      it("embeds local and data resources with aligned offsets and unchanged bytes", async () => {
        const target = join(dir, "mixed.glb");
        const local = join(dir, "mesh data.bin");
        writeFileSync(local, Buffer.from([11, 12, 13]));
        writeFileSync(
          target,
          buildGlb(
            {
              asset: { version: "2.0" },
              buffers: [
                { byteLength: 3 },
                { byteLength: 3, uri: "mesh%20data.bin" },
                { byteLength: 2, uri: "data:application/octet-stream,%FE%00" },
              ],
              bufferViews: [
                { buffer: 0, byteLength: 3 },
                { buffer: 1, byteOffset: 1, byteLength: 2 },
                { buffer: 2, byteLength: 2 },
              ],
              images: [{ uri: `data:image/webp;base64,${WEBP.toString("base64")}` }],
            },
            Buffer.from([5, 6, 7]),
          ),
        );
        const result = run(target);
        expect(result.stderr).toBe("");
        expect(result.status).toBe(0);
        const output = readFileSync(target);
        const { json, chunks } = parseGlb(output);
        expect(findGlbMetadata(json)).toEqual([]);
        expect(json.bufferViews).toEqual([
          { buffer: 0, byteLength: 3 },
          { buffer: 0, byteOffset: 5, byteLength: 2 },
          { buffer: 0, byteLength: 2, byteOffset: 8 },
          { buffer: 0, byteOffset: 12, byteLength: WEBP.length },
        ]);
        expect(json.images).toEqual([{ bufferView: 3, mimeType: "image/webp" }]);
        const data = output.subarray(chunks[1].start);
        expect([...data.subarray(0, 12)]).toEqual([5, 6, 7, 0, 11, 12, 13, 0, 254, 0, 0, 0]);
        expect(data.subarray(12, 12 + WEBP.length)).toEqual(WEBP);
        expect(readFileSync(local)).toEqual(Buffer.from([11, 12, 13]));
        writeFileSync(join(dir, "mixed.webp"), WEBP);
        expect(
          await renderMarkdown("![Mixed](mixed.glb)", { slug: "test", dir, label: "public/blog/test/" }),
        ).toContain("<figure");
      });
      it.each([
        ["texture", "./texture"],
        ["tile#1.webp", "tile%231.webp"],
      ])("embeds the local image %s into an image-only GLB", (filename, uri) => {
        const target = join(dir, "texture.glb");
        writeFileSync(join(dir, filename), WEBP);
        writeFileSync(target, buildGlb({ asset: { version: "2.0" }, images: [{ uri }] }));
        expect(run(target).status).toBe(0);
        const data = readFileSync(target);
        const { json, chunks } = parseGlb(data);
        expect(json.images).toEqual([{ mimeType: "image/webp", bufferView: 0 }]);
        expect(data.subarray(chunks[1].start, chunks[1].start + WEBP.length)).toEqual(WEBP);
      });

      it("rejects a literal URI fragment even when a matching file exists", () => {
        const target = join(dir, "fragment.glb");
        const uri = "tile#fragment.webp";
        writeFileSync(join(dir, uri), WEBP);
        const original = buildGlb({ asset: { version: "2.0" }, images: [{ uri }] });
        writeFileSync(target, original);
        expect(run(target).status).toBe(1);
        expect(readFileSync(target)).toEqual(original);
      });

      it.each([
        "https://example.invalid/model.bin",
        "../secret.bin",
        "%2e%2e/secret.bin",
        "//server/share.bin",
        "missing.bin",
        "C:source",
        "data:application/octet-stream;base64,!!",
      ])("fails without rewriting the model for %s", (uri) => {
        const target = join(dir, "unavailable.glb");
        const original = buildGlb({ asset: { version: "2.0", generator: "Tool" }, buffers: [{ byteLength: 1, uri }] });
        writeFileSync(target, original);
        expect(run(target).status).toBe(1);
        expect(readFileSync(target)).toEqual(original);
      });

      it("refuses a wrong argument and a file that is not a .glb", () => {
        expect(run().status).toBe(1);
        expect(run(join(dir, "x.gltf")).status).toBe(1);
        const bad = join(dir, "bad.glb");
        writeFileSync(bad, "nope");
        const result = run(bad);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain("not a .glb file");
      });
    });
  });
});
