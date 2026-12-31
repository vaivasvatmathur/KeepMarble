import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { expect, it } from "vitest";

it("stays under 60 KB compressed", async () => {
  const entry = fileURLToPath(new URL("./index.ts", import.meta.url));
  const out = await build({ entryPoints: [entry], bundle: true, minify: true, format: "esm", write: false });
  const kb = gzipSync(out.outputFiles[0]!.contents).length / 1024;
  console.info(`marbles: ${kb.toFixed(1)} KB compressed`);
  expect(kb).toBeLessThan(60);
});
