/**
 * Purpose: the per-entry consumer bundle sizes (consolidate-public-surface
 *   4.3) — the README stamps quote what a CONSUMER ships, measured from
 *   the emitted package, never a hand-written number (ACC-004). The demo
 *   PWA artifact is a demo-shell concern, not a library fact, so the old
 *   demo-total stamp is gone; these are the library facts.
 * Responsibilities: bundle the two consumer fixtures — the tutorial's
 *   counter app on @charly-vibes/tambor/core, and the same app mounted
 *   through @charly-vibes/tambor/spa — with esbuild (minified ESM,
 *   tree-shaken against the emitted dist/), then print one JSON object of
 *   raw and gzip bytes per fixture that tools/stamp-docs.sh stamps into
 *   README.md.
 * Rationale: a consumer's bundle is the reachable closure of what it
 *   imports, so the fixtures import the package name exactly like the
 *   docs teach (alias maps each public entry onto its emitted dist/
 *   module — the same files npm ships), and the numbers are stamped, so
 *   they cannot drift from the emit.
 */

import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

if (!existsSync(resolve("dist/index.js"))) {
  console.error("consumer-size: dist/ missing — run tsc -p tsconfig.build.json first");
  process.exit(1);
}

// The public entry map, alias-targeted at the emitted declarations' JS —
// the same closure a package install resolves through package.json exports.
const DIST = resolve("dist");
const ALIAS = {
  "@charly-vibes/tambor": resolve(DIST, "index.js"),
  "@charly-vibes/tambor/core": resolve(DIST, "core.js"),
  "@charly-vibes/tambor/components": resolve(DIST, "components/index.js"),
  "@charly-vibes/tambor/spa": resolve(DIST, "spa/mount.js"),
  "@charly-vibes/tambor/dom": resolve(DIST, "dom.js"),
};

// The two fixtures the README names: the tutorial counter on ./core, and
// the same app with the ./spa mount. Entry list mirrors the stamps.
const FIXTURES = [
  { key: "core", entry: "tools/consumer-size/counter-core.ts" },
  { key: "mount", entry: "tools/consumer-size/counter-mount.ts" },
];

const sizes = {};
for (const fixture of FIXTURES) {
  const result = await build({
    entryPoints: [fixture.entry],
    bundle: true,
    minify: true,
    format: "esm",
    platform: "browser",
    write: false,
    alias: ALIAS,
    logLevel: "silent",
  });
  // write:false with no outdir names the single bundle <stdout>; it is
  // the fixture's one output file.
  const js = result.outputFiles[0];
  if (js === undefined) {
    console.error(`consumer-size: no JS output for ${fixture.entry}`);
    process.exit(1);
  }
  sizes[fixture.key] = js.contents.length;
  sizes[`${fixture.key}Gz`] = gzipSync(js.contents).length;
}
console.log(JSON.stringify(sizes));
