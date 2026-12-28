// @vitest-environment jsdom
// Purpose: the built-bundle smoke test (tambor-y9d.2 acceptance) — the
//   actual dist/spa.js artifact mounts the Logo demo through the
//   real-DOM host and completes a dispatch → re-draw round trip, and the
//   build contract: dist/ carries every asset the bundle references —
//   dist/worker.js included (tambor-amb) — so a Pages deploy cannot 404
//   the logo worker into the silent fallback.
// Responsibilities: build the bundle exactly as build:spa does (esbuild
//   API, same entry and outfile), import it into a live jsdom document
//   (the entry boots on import), navigate to the logo demo through the
//   gallery nav, click the REAL drawn Run <button> node (events bubble
//   to the drawn root where the backend listens), and assert the cursor
//   label re-rendered 0/0 → 1/1.
// Rationale: the acceptance meter of tambor-y9d.2 names the built
//   dist/spa.js, not the source entry — a jsdom smoke over the artifact
//   is what proves the published bundle mounts (backend_portable). The
//   click targets the emitted button element itself (tambor-huu): real
//   user input lands on the drawn DOM, not a canvas surface, so the
//   smoke must exercise the same path. The click position comes from
//   the same view tree the corpus contracts use (scanOf + centreOf),
//   as in the gallery tests.

import { describe, expect, it, beforeAll, afterAll } from "vitest";
// test-only node access (tsconfig types:[vitest/globals] by design);
// the build runs in a child process — esbuild's node code inside the
// jsdom environment trips the TextEncoder invariant
// @ts-expect-error node builtin
import { execFileSync } from "node:child_process";
// @ts-expect-error node builtin
import { readFileSync, readdirSync } from "node:fs";

import { scanOf } from "./helpers/scan.ts";
import { acquireHeavyLock, type HeavyRelease } from "./helpers/heavy-lock.ts";
import { centreOf } from "./helpers/appview.ts";
import { createLogoApp } from "../apps/examples/logo/logo.ts";
import type { ButtonNode } from "../src/views/model.ts";
import type { HostDoc } from "../src/interop/domhost.ts";

// A dispatched click's repaint is frame-deferred under the default
// coalesced mount (add-frame-coalescing D2) — the same read-your-writes
// gap drive.ts settles for the spec pages (tambor-4h6). The bundle
// boots itself from #app, so there is no handle to flush(): await the
// same double-rAF settle before reading drawn text.
async function settle(): Promise<void> {
  // structural seam: the repo tsconfig has no DOM lib
  const host = globalThis as unknown as {
    requestAnimationFrame?: (cb: () => void) => number;
  };
  const raf = host.requestAnimationFrame;
  if (raf === undefined) return;
  // the repo lib target is pre-es2024: the executor form is the
  // only shape Promise offers here
  await new Promise<void>((resolve) => {
    raf(() => raf(() => resolve()));
  });
}

// jsdom's document, reached structurally (no lib.dom in tsconfig)
function hostDoc(): HostDoc {
  return (globalThis as { document?: unknown }).document as HostDoc;
}

// The structural DOM element type of the host seam.
type HostEl = ReturnType<HostDoc["createElement"]>;

function mouseEventCtor(): new (
  type: string,
  init: { clientX: number; clientY: number },
) => unknown {
  const ctor = (globalThis as { MouseEvent?: unknown }).MouseEvent;
  if (typeof ctor !== "function") throw new Error("MouseEvent unavailable");
  return ctor as new (
    type: string,
    init: { clientX: number; clientY: number },
  ) => unknown;
}

// bubbles: true — a real user click originates at the target element
// and bubbles up to the drawn root where the backend listens
// (tambor-huu); MouseEventInit defaults bubbles to false.
function clickAt(host: HostEl, x: number, y: number): void {
  const ME = mouseEventCtor();
  const init = { bubbles: true, clientX: x, clientY: y } as {
    bubbles: boolean;
    clientX: number;
    clientY: number;
  };
  host.dispatchEvent(new ME("pointerdown", init));
  host.dispatchEvent(new ME("pointerup", init));
}

// The Run button's centre in the demo's own view tree — the same
// position the mounted bundle draws it at (the view is pure state).
function runCentre(): readonly [number, number] {
  const app = createLogoApp();
  const found = scanOf(app.view())
    .find((f) => f.node.type === "button" && (f.node as ButtonNode).text === "Run");
  if (found === undefined) throw new Error("Run button not in the view");
  return centreOf(found);
}

let heavyRelease: HeavyRelease | undefined;

beforeAll(async () => {
  // shared-tree exclusion: build:spa wipes demo-dist/ (and the docs
  // generator its outdir) — hold the heavy lock for this file's whole
  // lifetime so no other heavy file reads those trees mid-wipe.
  heavyRelease = await acquireHeavyLock();
  // the build:spa recipe via the direct node form (no npm indirection
  // — same child-process call as spa-delivery/docs-delivery, C-9; a
  // child process: esbuild's node code cannot load inside jsdom)
  execFileSync("node", ["scripts/build-spa.mjs"], { stdio: "pipe" });
}, 420_000);

afterAll(() => heavyRelease?.());

describe("spa bundle — the build contract", () => {
  it("demo-dist/ carries every asset the deployed bundle references (the logo worker)", () => {
    // worker-client.ts constructs the Worker against a URL relative to
    // the bundled chunk: on Pages the site root is uploaded as-is, so a
    // referenced asset that build:spa does not emit 404s and the client
    // silently downgrades to the bounded in-thread fallback. The
    // contract: some shipped bundle file references ./worker.js and
    // demo-dist/worker.js exists as a real bundled asset (the worker
    // entry, worker-main's envelope included).
    const files = ["demo-dist/spa.js", "demo-dist/worker.js", "demo-dist/notebook-worker.js"];
    const dir = readdirSync("demo-dist/chunks").map((f: string) => `demo-dist/chunks/${f}`);
    let referenced = false;
    for (const f of [...files, ...dir]) {
      if (!f.endsWith(".js")) continue;
      if (readFileSync(f, "utf8").includes("./worker.js")) referenced = true;
    }
    expect(referenced).toBe(true);
    // the bundle serves worker-main's runProgram envelope — a marker from
    // the interpreter's typed failure, not a stray string. Splitting may
    // hoist the interpreter into a shared chunk, so scan every shipped js.
    const allJs = [...files, ...dir].filter((f) => f.endsWith(".js"));
    const marker = allJs.some((f) => readFileSync(f, "utf8").includes("don't know how to"));
    expect(marker).toBe(true);
  });
});

// add-spa-delivery: demo modules resolve through dynamic import() —
// the entry renders the nav synchronously but mounts asynchronously,
// so every post-boot/post-nav assertion waits for the content.
async function waitForDemoText(
  doc: HostDoc,
  text: string,
): Promise<HostEl> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const demo = doc.getElementById("demo");
    if (demo !== null && (demo as HostEl).textContent.includes(text)) {
      return demo as HostEl;
    }
    if (Date.now() > deadline) {
      throw new Error(`timeout waiting for demo text: ${text}`);
    }
    // @ts-expect-error host timer, reached structurally (no node types)
    await new Promise((resolve) => globalThis.setTimeout(resolve, 25));
  }
}

describe("spa bundle — demo-dist/spa.js mounts the logo demo", () => {
  it("boots, navigates to logo, and Run round-trips 0/0 → 1/1", async () => {
    const doc: HostDoc = hostDoc();
    // the mount point the entry looks up (getElementById("app"))
    const mount = doc.createElement("div");
    mount.setAttribute("id", "app");
    doc.body.appendChild(mount);

    // the variable specifier keeps tsc from demanding a .d.ts for the
    // build artifact; @vite-ignore defers to node ESM resolution
    const bundle: string = "../demo-dist/spa.js";
    await import(/* @vite-ignore */ bundle);

    // the entry built the gallery nav; select the logo demo
    const navs = Array.from(doc.body.querySelectorAll("nav"));
    expect(navs.length).toBeGreaterThan(0);
    let logo: HostEl | undefined;
    for (const b of (navs[0] as unknown as HostEl).querySelectorAll("button")) {
      if (b.textContent === "logo") logo = b as unknown as HostEl;
    }
    expect(logo).toBeDefined();
    (logo as HostEl).dispatchEvent(new (mouseEventCtor())("click", { clientX: 0, clientY: 0 }));

    const demo = await waitForDemoText(doc, "tambor logo");
    expect(demo.textContent).toContain("0/0");

    // click the REAL drawn element (tambor-huu): the emitted <button>
    // node itself, so the event bubbles to the drawn root the backend
    // listens on — the same path real user input takes
    const run = Array.from((demo as HostEl).querySelectorAll("button")).find(
      (b) => b.textContent === "Run",
    );
    expect(run).toBeDefined();
    const [x, y] = runCentre();
    clickAt(run as unknown as HostEl, x, y);
    await settle();

    expect((demo as HostEl).textContent).toContain("1/1");
  });

  it("keyed-table Build 1000 round-trips through the drawn button (tambor-yx8)", async () => {
    const doc: HostDoc = hostDoc();
    const mount = doc.createElement("div");
    mount.setAttribute("id", "app");
    doc.body.appendChild(mount);
    const bundle: string = "../demo-dist/spa.js";
    await import(/* @vite-ignore */ bundle);

    const navs = Array.from(doc.body.querySelectorAll("nav"));
    let keyed: HostEl | undefined;
    for (const b of (navs[0] as unknown as HostEl).querySelectorAll("button")) {
      if (b.textContent === "keyed-table") keyed = b as unknown as HostEl;
    }
    expect(keyed).toBeDefined();
    (keyed as HostEl).dispatchEvent(new (mouseEventCtor())("click", { clientX: 0, clientY: 0 }));

    const demo = await waitForDemoText(doc, "bench key-table");

    const build = Array.from((demo as HostEl).querySelectorAll("button")).find(
      (b) => b.textContent === "Build 1000",
    );
    expect(build).toBeDefined();
    clickAt(build as unknown as HostEl, 0, 0);
    await settle();

    expect((demo as HostEl).textContent).toContain("row 999");
  });
});
