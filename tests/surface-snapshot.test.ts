// Purpose: pin the public runtime surface of the package (tambor-2g2) — the
//   exact exported names of every `exports` entry of package.json.
// Responsibilities: emit tsconfig.build.json into a temp dir (never the repo
//   dist/), import each entry there in bare Node, and fail naming the entry
//   and the added or removed export. An intentional surface change edits
//   SURFACE in the same commit.
// Rationale: openspec/changes/add-architecture-guards — the snapshot reads
//   the emitted build, not the source barrels, because the emitted surface
//   is what consumers import.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
/** Node builtins are typed at the use site: @types/node is not a dependency. */
// @ts-expect-error node builtin
import { execFileSync } from "node:child_process";
// @ts-expect-error node builtin
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
// @ts-expect-error node builtin
import { tmpdir } from "node:os";
// @ts-expect-error node builtin
import { join } from "node:path";

type Surface = Record<string, readonly string[]>;

/** Expected export names per `exports` key, in Array#sort order. */
const SURFACE: Surface = {
  ".": [
    "TERMINATED_MESSAGE",
    "appendSeries",
    "boundedSeries",
    "bufferEquals",
    "cachedRaster",
    "canvasLayer",
    "concatPath",
    "createSelector",
    "defui",
    "dispatch",
    "each",
    "effects",
    "events",
    "filterNav",
    "foldSeries",
    "interDispatch",
    "jsOps",
    "label",
    "layerHost",
    "layout",
    "makeOpsApp",
    "makeRegistry",
    "makeWorkerEffect",
    "makeWorkerEffectRunner",
    "memo",
    "newestSeries",
    "nthNav",
    "paths",
    "rasterize",
    "refs",
    "runWorkerEffect",
    "seamDelete",
    "seamSelect",
    "seamSet",
    "seamUpdate",
    "timers",
    "views",
    "vstack",
    "workerEffectEffects",
    "workerEffectHandler",
  ],
  "./core": [
    "ALL",
    "CONTAINER_SIZE_KEY",
    "END",
    "FIRST",
    "LAST",
    "MAP_VALS",
    "META",
    "bounds",
    "button",
    "cell",
    "center",
    "checkbox",
    "children",
    "closures",
    "collectOne",
    "compose",
    "currentLabelMeasure",
    "defaultHandler",
    "defaultMeasure",
    "defref",
    "defui",
    "deletePath",
    "drop",
    "filter",
    "fnOf",
    "assertPortable",
    "fromJson",
    "height",
    "horizontalLayout",
    "isBuiltin",
    "isCell",
    "isElem",
    "isGroup",
    "isNavigator",
    "isRef",
    "isSpecial",
    "key",
    "keyed",
    "keywordPred",
    "label",
    "makeApp",
    "makeNode",
    "nilToVal",
    "normalize",
    "nth",
    "on",
    "onBubble",
    "onPairs",
    "onShared",
    "origin",
    "path",
    "rectangle",
    "ref",
    "refHost",
    "resolveStretch",
    "root",
    "roundedRectangle",
    "select",
    "setHeight",
    "setPath",
    "setWidth",
    "spacer",
    "tableLayout",
    "take",
    "toJson",
    "translate",
    "typedOn",
    "updatePath",
    "verticalLayout",
    "width",
    "withColor",
    "withStrokeWidth",
    "withStyle",
    "wrapOn",
  ],
  "./components": [
    "DEFAULT_TEXTAREA_PROFILE",
    "TERMINATED_MESSAGE",
    "appendSeries",
    "boundedSeries",
    "bufferEquals",
    "button",
    "cachedRaster",
    "call",
    "canvasLayer",
    "checkbox",
    "contentExtent",
    "counter",
    "createSelector",
    "defineComponent",
    "dropdown",
    "dropdownList",
    "fixedMetrics",
    "foldSeries",
    "hoverEffects",
    "hoverRefs",
    "initialTextareaExtra",
    "layerHost",
    "makeWorkerEffect",
    "makeWorkerEffectRunner",
    "memo",
    "newestSeries",
    "numericEffects",
    "onHover",
    "onMouseOut",
    "pinnedPanel",
    "rasterize",
    "render",
    "rowOffset",
    "runWorkerEffect",
    "scrollbarRefs",
    "scrollview",
    "selectEffects",
    "selectListRefs",
    "selectRefs",
    "setHeight",
    "setWidth",
    "slider",
    "sliderRefs",
    "stretchHeight",
    "stretchWidth",
    "textarea",
    "textareaEffects",
    "textareaRefs",
    "virtualList",
    "virtualListView",
    "windowFor",
    "windowSummary",
    "workerEffectEffects",
    "workerEffectHandler",
  ],
  "./spa": ["domMeasure", "mount", "whenHostFontsReady"],
  "./dom": [
    "DomBackend",
    "RealDomElement",
    "SimCanvas",
    "SimElement",
    "computedStyle",
    "createCanvas",
    "realDomFactory",
  ],
};

/** `exports` entries that resolve to a module (package.json itself does not). */
function moduleEntries(): [string, string][] {
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
    exports: Record<string, string | { import: string }>;
  };
  return Object.entries(pkg.exports).flatMap(([key, target]): [string, string][] =>
    typeof target === "string" ? [] : [[key, target.import]],
  );
}

/** Import every entry of the build in `outDir` in one bare-Node ESM process; the
 *  import is dynamic because the files exist only once the temp build has run. */
function emittedSurface(outDir: string): Surface {
  const files = moduleEntries().map(([key, target]) => [key, join(outDir, target.replace("./dist/", ""))]);
  const script =
    "const out = {};" +
    "for (const [key, file] of JSON.parse(process.argv[1])) out[key] = Object.keys(await import(file)).sort();" +
    "console.log(JSON.stringify(out));";
  const stdout = execFileSync("node", ["--input-type=module", "-e", script, JSON.stringify(files)], {
    encoding: "utf8",
  }) as string;
  return JSON.parse(stdout) as Surface;
}

/** One line per difference, e.g. `./core: added foo`. */
function drift(entry: string, actual: readonly string[], expected: readonly string[]): string[] {
  return [
    ...actual.filter((name) => !expected.includes(name)).map((name) => `${entry}: added ${name}`),
    ...expected.filter((name) => !actual.includes(name)).map((name) => `${entry}: removed ${name}`),
  ];
}

const OUT_DIR: string = mkdtempSync(join(tmpdir(), "surface-snapshot-"));
let actual: Surface;

beforeAll(() => {
  execFileSync("npx", ["tsc", "-p", "tsconfig.build.json", "--outDir", OUT_DIR], { stdio: "pipe" });
  /** The temp dir sits outside the package, so mark its .js output as ESM. */
  writeFileSync(join(OUT_DIR, "package.json"), '{"type":"module"}');
  actual = emittedSurface(OUT_DIR);
}, 120_000);

afterAll(() => rmSync(OUT_DIR, { recursive: true, force: true }));

describe("public surface snapshot", () => {
  it("covers exactly the module entries of the exports map", () => {
    expect(moduleEntries().map(([key]) => key)).toEqual(Object.keys(SURFACE));
  });

  it.each(Object.entries(SURFACE))("%s exports exactly the pinned names", (entry, expected) => {
    expect(drift(entry, actual[entry] ?? [], expected)).toEqual([]);
  });
});
