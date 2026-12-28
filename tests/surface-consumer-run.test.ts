/**
 * Purpose: distribution.packaging — the consumer-shaped RUN gate
 *   (consolidate-public-surface 6.2): the docs' two runnable apps —
 *   the README Quickstart and the tutorial's from-scratch counter —
 *   are installed from the PACKED tarball (never a symlink) into a
 *   pristine project, compiled there with tsc under zero casts, and
 *   then EXECUTED under jsdom: the counter shows 0, the "+1" effect
 *   the drawn button routes dispatches, and the DOM re-renders 1.
 * Responsibilities: four first-render steps, no more — (1) install
 *   (npm pack + clean npm i), (2) write the apps verbatim from the
 *   docs' own fences (guideCodeFences, the one extraction seam),
 *   (3) mount (each app mounts itself on import), (4) dispatch (the
 *   assertion phases read 0 → dispatch → read 1). A tsc --noEmit
 *   pass over the consumer project proves the compile half; the
 *   jsdom child process proves the runtime half and exits non-zero
 *   naming the first failed phase.
 * Rationale: tests/surface-consumer-compile.test.ts pins that the
 *   surface and the docs' fences CONSUME (type-check) against the
 *   built tree; only a real tarball install proves they survive npm.
 *   The run gate closes the loop the compile gate leaves open: docs
 *   code that types but does not draw fails here. The heavy lock is
 *   held for the file's whole lifetime — npm pack's prepack builds
 *   dist/ and races the other packing files (CI-red 42082454763).
 */

// @ts-expect-error node builtin
import { execFileSync } from "node:child_process";
// @ts-expect-error node builtin
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
// @ts-expect-error node builtin
import { tmpdir } from "node:os";
// @ts-expect-error node builtin
import { join } from "node:path";
// @ts-expect-error node builtin
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { guideCodeFences } from "../apps/docs/content/check.ts";
import { guides } from "../apps/docs/content/guides.ts";
import { acquireHeavyLock, type HeavyRelease } from "./helpers/heavy-lock.ts";

/** Node's process, reached structurally (tsconfig types exclude node;
 * same pattern as tests/helpers/heavy-lock.ts). */
const nodeProc = globalThis as unknown as {
  process: { readonly cwd: () => string };
};
/** The repo root: execFileSync defaults here, and the runner's jsdom
 * import resolves from this tree's node_modules. */
const REPO_ROOT = nodeProc.process.cwd();
const OUT = mkdtempSync(join(tmpdir(), "consumer-run-"));
const PROJECT = join(OUT, "consumer");
const DIST = join(PROJECT, "dist");
let heavyRelease: HeavyRelease | undefined;

/** The README Quickstart's runnable fence: the one ```ts block that
 * builds the app AND mounts it (the later-fences snippet is prose
 * material, not the runnable app). */
function readmeQuickstartFence(): string {
  const fences = guideCodeFences(readFileSync("README.md", "utf8"));
  const app = fences.find((code) => code.includes("makeApp") && code.includes("mount("));
  if (!app) throw new Error("README lost its runnable quickstart fence");
  return app;
}

/** The tutorial's final fence: the quickstart guide page's ```ts block
 * that mounts the counter ({ size: [300, 300] }), plus one export line
 * so the run gate can dispatch the drawn button's effect (the docs'
 * fence bodies stay verbatim). */
function tutorialCounterModule(): string {
  const page = guides.find((g) => g.id === "quickstart");
  if (!page) throw new Error("the quickstart guide page vanished");
  const fences = guideCodeFences(page.content);
  const app = fences.find((code) => code.includes("makeApp") && code.includes("mount("));
  if (!app) throw new Error("the tutorial lost its runnable mount fence");
  return `${app}\n// the run gate's dispatch seam: the app the fence built, re-named\n// for export (a plain binding, no \`as\` alias — this gate pins zero casts)\nexport const counterApp = app;\nexport const counterPath = $n;\n`;
}

/** The jsdom runner: a plain node script (the consumer project is ESM,
 * jsdom reached from THIS repo's node_modules by absolute path). The
 * JSDOM window ships no requestAnimationFrame, so the mount's
 * coalescer falls back to the per-dispatch synchronous draw — every
 * assert below is deterministic with no frame waiting. */
const RUNNER = `
import { JSDOM } from ${JSON.stringify(pathToFileURL(join(REPO_ROOT, "node_modules", "jsdom", "lib", "api.js")).href)};
import { pathToFileURL } from "node:url";

const dom = new JSDOM("<!doctype html><html><body><div id='app'></div></body></html>");
globalThis.document = dom.window.document;
globalThis.window = dom.window;

function phase(name, check) {
  try {
    check();
    console.log("phase ok: " + name);
  } catch (err) {
    console.error("phase FAILED: " + name + " — " + (err && err.message));
    process.exit(1);
  }
}

// Step 3 — mount: importing each app module runs its docs fence
// verbatim, mounting into #app and drawing synchronously (no rAF).

const qs = await import(pathToFileURL(${JSON.stringify(join(DIST, "quickstart-app.js"))}).href);
const qsText = () => document.getElementById("app").textContent;
phase("quickstart renders count 1 (state 0 + the fence's own dispatch)", () => {
  if (!qsText().includes("count 1")) throw new Error("drawn: " + JSON.stringify(qsText()));
});
phase("quickstart drew the +1 button", () => {
  if (!qsText().includes("+1")) throw new Error("drawn: " + JSON.stringify(qsText()));
});
// the second app needs its own host: drop the first mount's host
document.getElementById("app").innerHTML = "";

const tut = await import(pathToFileURL(${JSON.stringify(join(DIST, "counter-tutorial.js"))}).href);
const tutText = () => document.getElementById("app").textContent;
phase("tutorial counter renders count 0 before any dispatch", () => {
  if (!tutText().includes("count 0")) throw new Error("drawn: " + JSON.stringify(tutText()));
});
phase("tutorial drew the +1 button", () => {
  if (!tutText().includes("+1")) throw new Error("drawn: " + JSON.stringify(tutText()));
});

// Step 4 — dispatch: the exact effect the drawn "+1" button routes.
tut.counterApp.dispatch(["add", tut.counterPath, 1]);
phase("tutorial counter re-renders count 1 after the dispatch", () => {
  if (!tutText().includes("count 1")) throw new Error("drawn: " + JSON.stringify(tutText()));
});
console.log("consumer-run: all phases ok");
`;

beforeAll(async () => {
  heavyRelease = await acquireHeavyLock();
  // Step 1 — install: pack the REAL tarball (prepack builds dist/),
  // then a clean npm install into a pristine project — no symlinks.
  const packed = execFileSync("npm", ["pack", "--silent", "--pack-destination", OUT], {
    stdio: "pipe",
  })
    .toString()
    .trim()
    .split("\n")
    .pop();
  const tarball = join(OUT, packed!);
  expect(existsSync(tarball)).toBe(true);
  const name = (JSON.parse(readFileSync("package.json", "utf8")) as { name: string }).name;
  const scope = name.split("/")[0];
  mkdirSync(join(PROJECT, "node_modules", scope), { recursive: true });
  // ESM consumer: npm init's default (CommonJS) would emit require()
  // calls against the import-only exports map — PATH_NOT_EXPORTED
  writeFileSync(
    join(PROJECT, "package.json"),
    JSON.stringify({ name: "consumer", private: true, type: "module" }, null, 2),
  );
  execFileSync("npm", ["i", "--no-save", "--silent", tarball], { cwd: PROJECT, stdio: "pipe" });
  // the install is a real directory unpacked from the tarball
  const installed = statSync(join(PROJECT, "node_modules", name));
  expect(installed.isDirectory()).toBe(true);
  expect(existsSync(join(PROJECT, "node_modules", name, "package.json"))).toBe(true);

  // Step 2 — write the apps: the docs' own fences, verbatim.
  writeFileSync(
    join(PROJECT, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "es2022",
          lib: ["es2022", "dom"],
          module: "nodenext",
          moduleResolution: "nodenext",
          strict: true,
          noEmit: false,
          outDir: "dist",
        },
        include: ["*.ts"],
      },
      null,
      2,
    ),
  );
  writeFileSync(join(PROJECT, "quickstart-app.ts"), readmeQuickstartFence());
  writeFileSync(join(PROJECT, "counter-tutorial.ts"), tutorialCounterModule());
  writeFileSync(join(PROJECT, "run-probe.mjs"), RUNNER);
}, 240_000);

afterAll(() => {
  rmSync(OUT, { recursive: true, force: true });
  heavyRelease?.();
});

describe("consumer run gate (packed tarball, jsdom)", () => {
  it("p_consumer_run_compile: the Quickstart and tutorial apps compile in the packed install with zero casts", () => {
    const sources = [
      readFileSync(join(PROJECT, "quickstart-app.ts"), "utf8"),
      readFileSync(join(PROJECT, "counter-tutorial.ts"), "utf8"),
    ];
    for (const src of sources) {
      expect(src.includes(" as "), "a cast (zero casts: no `as`; the `!` non-null assertion is not a cast)").toBe(false);
      expect(
        src.includes("@ts-expect-error"),
        "a suppression (zero casts: no @ts-expect-error in the docs' apps)",
      ).toBe(false);
    }
    expect(() =>
      execFileSync("npx", ["tsc", "-p", join(PROJECT, "tsconfig.json")], { stdio: "pipe" }),
    ).not.toThrow();
  }, 180_000);

  it("p_consumer_run_jsdom: Quickstart and counter tutorial run under jsdom — 0, dispatch, 1", () => {
    const out = execFileSync("node", [join(PROJECT, "run-probe.mjs")], {
      stdio: "pipe",
      cwd: PROJECT,
    }).toString();
    expect(out.includes("consumer-run: all phases ok")).toBe(true);
    // every phase reported, none failed silently
    expect((out.match(/phase ok: /g) ?? []).length).toBe(5);
  }, 120_000);
});
