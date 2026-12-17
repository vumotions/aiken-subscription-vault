// Workaround for libsodium-wrappers-sumo's ESM build referencing a sibling
// `./libsodium-sumo.mjs` it doesn't ship; the real file lives in the separate
// `libsodium-sumo` package of the same version. Under pnpm's non-hoisted
// layout the relative import fails, so we copy the matching file in.
// Runs on postinstall so it survives reinstalls.

import { existsSync, readdirSync, copyFileSync } from "node:fs";
import { join } from "node:path";

const pnpmDir = join(process.cwd(), "node_modules", ".pnpm");
if (!existsSync(pnpmDir)) process.exit(0);

let patched = 0;
for (const entry of readdirSync(pnpmDir)) {
  const m = entry.match(/^libsodium-wrappers-sumo@([\d.]+)/);
  if (!m) continue;
  const version = m[1];
  const dest = join(
    pnpmDir,
    entry,
    "node_modules/libsodium-wrappers-sumo/dist/modules-sumo-esm/libsodium-sumo.mjs",
  );
  if (existsSync(dest)) continue;
  const src = join(
    pnpmDir,
    `libsodium-sumo@${version}`,
    "node_modules/libsodium-sumo/dist/modules-sumo-esm/libsodium-sumo.mjs",
  );
  if (existsSync(src)) {
    copyFileSync(src, dest);
    patched++;
  }
}
console.log(`fix-libsodium: patched ${patched} wrapper(s)`);
