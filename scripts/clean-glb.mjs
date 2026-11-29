// Removes what the build refuses from a .glb: the tool name, copyright, extra data, file-like names (ticket #97). Run it
// on a model you exported before you put it in public/blog/<slug>/:
//   npm run glb:clean -- path/to/model.glb
// It rewrites only that file, in place, and keeps it a valid .glb. A `uri` that points outside the file is not removed,
// because the model would break: export it again with everything inside the .glb.
import { readFileSync, writeFileSync } from "node:fs";
import { cleanGlb } from "./model-files.mjs";

const [file, ...extra] = process.argv.slice(2);
if (!file || extra.length > 0 || !/\.glb$/i.test(file)) {
  console.error("usage: npm run glb:clean -- <file.glb>");
  process.exit(1);
}
let result;
try {
  result = cleanGlb(readFileSync(file));
} catch (error) {
  console.error(`glb:clean: ${file}: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
if (result.removed.length > 0) {
  writeFileSync(file, result.buffer);
}
console.log(
  result.removed.length > 0
    ? `glb:clean: ${file}: removed ${result.removed.join(", ")}`
    : `glb:clean: ${file}: nothing to remove`,
);
if (result.kept.length > 0) {
  console.error(
    `glb:clean: ${file}: ${result.removed.length > 0 ? "partly cleaned; " : ""}cannot remove ${result.kept.join(", ")} (export the model with everything inside the .glb)`,
  );
  process.exit(1);
}
