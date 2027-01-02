// Makes the glass marbles for the public pages with the app's own renderer, so they match the tray: pnpm --filter @keepmarble/web glass
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

const SIZE = 360, folder = "public/glass";
const entry = `
import { webglPainter } from "../../packages/marbles/src/render/webgl";
import { rgb, Shape } from "../../packages/marbles/src/render/painter";
import { glass } from "../../packages/ui/src/index";
// The clouded ones are how the tray shows a private note, and a note that is about to leave.
const looks = [...Object.entries(glass).map(([name, hex]) => [name, hex, 0]), ["private", "#8a9691", 1], ["leaving", glass.tangerine, 0.62]];
window.make = () => looks.map(([name, hex, frost], i) => {
  const canvas = document.createElement("canvas"), painter = webglPainter(canvas);
  if (!painter) throw new Error("This needs a graphics card.");
  painter.resize(${SIZE}, ${SIZE}, 1);
  painter.draw([{ shape: Shape.marble, x: ${SIZE / 2}, y: ${SIZE / 2}, r: ${SIZE / 2 - 3}, angle: 0.5 + i * 0.9, colour: rgb(hex), alpha: 1, seed: (i * 0.37 + 0.12) % 1, frost }]);
  const picture = canvas.toDataURL("image/webp", 0.86);
  painter.destroy();
  return [name, picture.split(",")[1]];
});`;
const { outputFiles } = await build({ stdin: { contents: entry, resolveDir: ".", loader: "ts" }, bundle: true, write: false, format: "iife" });
const browser = await chromium.launch({ channel: "msedge", args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
await page.addScriptTag({ content: outputFiles[0].text });
await mkdir(folder, { recursive: true });
for (const [name, data] of await page.evaluate("make()")) {
  await writeFile(`${folder}/${name}.webp`, Buffer.from(data, "base64"));
  console.log(name, `${(data.length * 0.00075).toFixed(1)} KB`);
}
await browser.close();
