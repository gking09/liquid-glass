import { build } from "esbuild";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

mkdirSync("dist", { recursive: true });
const banner = "/*! liquid-glass | MIT | (c) George King | https://github.com/gking09/liquid-glass */";
const common = { entryPoints: ["src/index.ts"], bundle: true, target: "es2020", legalComments: "none", banner: { js: banner } };
await build({ ...common, format: "esm", outfile: "dist/liquid-glass.js" });
await build({ ...common, format: "iife", minify: true, outfile: "dist/liquid-glass.min.js" });
copyFileSync("src/liquid-glass.css", "dist/liquid-glass.css");
await build({ entryPoints: ["src/liquid-glass.css"], minify: true, outfile: "dist/liquid-glass.min.css", banner: { css: banner } });
writeFileSync("dist/index.d.ts", `/** Switches a bar on; returns the function that takes it off. */
export function liquidGlass(nav: HTMLElement): () => void;
/** Finds every [data-liquid-glass] under \`root\`. Bars on the page are found on their own. */
export function liquidGlassAll(root?: ParentNode): void;
`);
for (const f of ["liquid-glass.css", "liquid-glass.min.js"]) copyFileSync(`dist/${f}`, `docs/${f}`);
console.log("built dist/ and docs/");
