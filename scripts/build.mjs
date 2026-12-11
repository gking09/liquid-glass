import { build } from "esbuild";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

mkdirSync("dist", { recursive: true });
const common = { entryPoints: ["src/index.ts"], bundle: true, target: "es2020", legalComments: "none" };
await build({ ...common, format: "esm", outfile: "dist/glass-tabbar.js" });
await build({ ...common, format: "iife", minify: true, outfile: "dist/glass-tabbar.min.js" });
copyFileSync("src/glass-tabbar.css", "dist/glass-tabbar.css");
await build({ entryPoints: ["src/glass-tabbar.css"], minify: true, outfile: "dist/glass-tabbar.min.css" });
writeFileSync("dist/index.d.ts", `/** Switches a bar on; returns the function that takes it off. */
export function glassTabbar(nav: HTMLElement): () => void;
/** Finds every [data-glass-tabbar] under \`root\`. Bars on the page are found on their own. */
export function glassTabbars(root?: ParentNode): void;
`);
for (const f of ["glass-tabbar.css", "glass-tabbar.min.js"]) copyFileSync(`dist/${f}`, `docs/${f}`);
console.log("built dist/ and docs/");
