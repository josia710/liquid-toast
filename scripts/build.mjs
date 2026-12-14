// Builds dist/: liquid-toast.js (IIFE, auto-boots), liquid-toast.esm.js (ESM), liquid-toast.css (minified).
import { build, transform } from "esbuild";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

const banner = "/*! liquid-toast | MIT | motion inspired by Sileo (github.com/hiaaryan/sileo, MIT) */";
await mkdir("dist", { recursive: true });
await build({ entryPoints: ["resources/js/browser.js"], bundle: true, minify: true, format: "iife", target: "es2020", outfile: "dist/liquid-toast.js", banner: { js: banner }, legalComments: "none" });
await build({ entryPoints: ["resources/js/liquid-toast.js"], bundle: true, minify: true, format: "esm", target: "es2020", outfile: "dist/liquid-toast.esm.js", banner: { js: banner }, legalComments: "none" });
const css = await transform(await readFile("resources/css/liquid-toast.css", "utf8"), { loader: "css", minify: true, target: ["chrome111", "safari16.4", "firefox113"], legalComments: "none" });
await writeFile("dist/liquid-toast.css", banner + "\n" + css.code);
await copyFile("resources/js/liquid-toast.d.ts", "dist/liquid-toast.d.ts");
for (const f of ["dist/liquid-toast.js", "dist/liquid-toast.esm.js", "dist/liquid-toast.css"]) {
  const b = await readFile(f);
  console.log(f.padEnd(22), (b.length / 1024).toFixed(1) + " KB", "gzip " + (gzipSync(b, { level: 9 }).length / 1024).toFixed(1) + " KB");
}
