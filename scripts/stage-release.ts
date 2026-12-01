// Writes dist/sdk/package.json, the manifest a release ships. `vp pack` has already put the compiled
// code in dist/sdk/dist. The repo's own manifest exports TypeScript source instead, and Bun does not
// apply `exports` from `publishConfig`.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";

const sourceManifest = JSON.parse(readFileSync("packages/sdk/package.json", "utf8")) as object;
const releaseManifest = {
  ...sourceManifest,
  main: "./dist/index.js",
  types: "./dist/index.d.ts",
  exports: { ".": { types: "./dist/index.d.ts", default: "./dist/index.js" } },
  files: ["dist", "CHANGELOG.md"],
};

writeFileSync("dist/sdk/package.json", `${JSON.stringify(releaseManifest, null, 2)}\n`);
for (const file of ["README.md", "LICENSE", "CHANGELOG.md"]) copyFileSync(file, `dist/sdk/${file}`);
