// Makes dist/, the files inside the app. They load nothing from the internet.
import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });
await mkdir("dist");
await build({ entryPoints: ["ui/widget.ts"], bundle: true, minify: true, format: "esm", target: "es2022", outfile: "dist/widget.js" });
for (const file of ["index.html", "widget.css"]) await cp(`ui/${file}`, `dist/${file}`);
// The same fonts as the website, kept inside the app.
await cp("node_modules/@fontsource/gloock/files/gloock-latin-400-normal.woff2", "dist/gloock.woff2");
await cp("node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2", "dist/figtree.woff2");
