/**
 * Purpose: distribution.packaging — the consumer-shaped compile gate for
 *   the exports map (consolidate-public-surface 1.1): a fresh project that
 *   imports the component set from ./components, the typed core from
 *   ./core and the event router `dispatch` from the root entry compiles
 *   under tsc. Task 4.1/4.2 extends the same project with every ```ts
 *   code fence the docs teach — the README Quickstart and the guide
 *   registry's fences (extracted through check.ts's guideCodeFences, the
 *   one extraction seam) compile VERBATIM against the package, so no doc
 *   can teach an unreachable import or code that does not type-check.
 * Responsibilities: emit the build into a temp dir, lay it out as an
 *   installable package (package.json exports mirroring the real map,
 *   ./dist/ rewritten to ./), symlink it into a consumer project's
 *   node_modules and run `tsc --noEmit` over the consumer module plus
 *   every README/guide fence — no casts.
 * Rationale: tests/surface-snapshot.test.ts pins the emitted runtime
 *   names; this test pins that the emitted declarations CONSUME
 *   correctly — the subpath imports, the one-name-per-concept surface
 *   (label, Handler the view union, StateHandler, Effect, Path) and the
 *   typed makeApp are consumer-visible contracts that only a real
 *   consumer project proves — and that the docs cannot drift from the
 *   package they teach (the compile IS the enforcement, not a one-off).
 */

// @ts-expect-error node builtin
import { execFileSync } from "node:child_process";
// @ts-expect-error node builtin
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
// @ts-expect-error node builtin
import { tmpdir } from "node:os";
// @ts-expect-error node builtin
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { guideCodeFences } from "../apps/docs/content/check.ts";
import { guides } from "../apps/docs/content/guides.ts";

const OUT = mkdtempSync(join(tmpdir(), "consumer-compile-"));
const PROJECT = join(OUT, "consumer");

/** The consumer module: every subpath, used as the docs teach. */
const CONSUMER = `
import {
  call,
  counter,
  defineComponent,
  initialTextareaExtra,
  numericEffects,
  render,
  scrollbarRefs,
  scrollview,
  slider,
  textarea,
  textareaEffects,
  textareaRefs,
  virtualList,
  type TextareaExtra,
} from "@charly-vibes/tambor/components";
import {
  defaultHandler,
  horizontalLayout,
  isCell,
  cell,
  key,
  label,
  makeApp,
  on,
  refHost,
  root,
  select,
  setPath,
  typedOn,
  type App,
  type AppEffect,
  type Effect,
  type EffectMap,
  type Elem,
  type IntentList,
  type Path,
  type StateHandler,
} from "@charly-vibes/tambor/core";
import { mount as mountSpa } from "@charly-vibes/tambor/spa";
import { dispatch } from "@charly-vibes/tambor";

interface State {
  readonly num: number;
  readonly text: string | null;
  readonly "textarea-state": TextareaExtra;
}
const initialState: State = {
  num: 0,
  text: null,
  "textarea-state": initialTextareaExtra(),
};
const $num = key(root<State>(), "num");
const $text = key(root<State>(), "text");
const $extra = key(root<State>(), "textarea-state");

// ./components: the component set, the model primitives and the effect
// maps, wired the way the components' specs teach.
const editor: Elem = textarea({
  text: null,
  textPath: $text,
  extraPath: $extra,
  focus: undefined,
  state: initialTextareaExtra(),
  font: null,
});
const box = defineComponent("box", ["n"], (props) => label(String(props.n)));
const tree: unknown = render(call(box, { n: 1 }));
const counted: unknown = render(call(counter, { num: $num }));
const slid: unknown = render(call(slider, { num: $num }));
const listed: unknown = render(call(virtualList, { rows: [], rowHeight: 12 }));
const scrolled: unknown = render(
  call(scrollview, { "scroll-bounds": [200, 200], body: label("hi") }),
);
const refs = refHost([scrollbarRefs, textareaRefs]);
const editingEffects = textareaEffects();

// ./core, typed: makeApp closes dispatch to the app's effect union; the
// state handler type is StateHandler (Handler is the view handler union).
const handler: StateHandler = (state, effects, ctx) =>
  defaultHandler(state, effects, ctx);
const app: App<State> = makeApp<State>({
  state: initialState,
  effects: numericEffects,
  view: (s) => horizontalLayout([label(String(s.num)), editor]),
});
app.dispatch(["set", $num, 2]);
app.dispatch(["update", $num, (n: number) => n + 1]);
const n: number = app.getState().num;
const chosen: number = select(app.getState(), $num);
const written = setPath(app.getState(), $num, 7);
const atom = cell(0);
const atomCheck = isCell(atom);
const typed = typedOn<State, EffectMap>();
const node = on("mouse-down", []);
const intercepted = typed("inc", []);
const intents: IntentList = [];
const custom: Effect = ["inc", $num];
type Union = AppEffect<State, typeof numericEffects>;
const unionCheck: Union = custom;
void handler;
void tree;
void counted;
void slid;
void listed;
void scrolled;
void refs;
void editingEffects;
void n;
void chosen;
void written;
void atom;
void atomCheck;
void node;
void intercepted;
void intents;
void unionCheck;

// the root entry: dispatch is the event router (events/dispatch).
const routed = dispatch(label("hi"), { type: "mouse-down", pos: [1, 1] });
void routed;

// ./spa: the mount takes lib.dom Document/HTMLElement with NO casts
// (consolidate-public-surface 2.1) — the consumer writes document and
// the element from getElementById directly. jsdom ships no npm types;
// lib.dom is the DOM surface jsdom implements, and the vitest jsdom
// suite pins the runtime compatibility.
const appRoot: HTMLElement | null = document.getElementById("app");
const spaHandle = mountSpa(document, appRoot!, () => app, {
  size: [300, 300],
  mode: "immediate",
});
const containerFit = mountSpa(document, appRoot!, () => app, {
  size: "container",
});
void spaHandle.backend;
void spaHandle.surface;
void spaHandle.flush;
void spaHandle.unmount;
void containerFit.unmount;

// Negative pins (2.1): a member-missing doc or element object must NOT
// compile — the structural seam stays an honest minimal member set. If a
// narrowing ever made these pass, the unused directives fail the gate.
// @ts-expect-error a doc object without createElement fails the mount seam
mountSpa({ getElementById: () => null }, appRoot!, () => app);
// @ts-expect-error an element without the insert seam fails the mount seam
mountSpa(document, { setAttribute: () => {} }, () => app);
`;

/** The docs' runnable fences: README ```ts blocks plus every guide
 * page's fences, each as its own consumer module named by source. One
 * fence that fails to compile fails the whole gate naming its file. */
const docFences: ReadonlyArray<{ readonly name: string; readonly code: string }> = [
  ...guideCodeFences(readFileSync("README.md", "utf8")).map((code, i) => ({
    name: `readme-fence-${i}`,
    code,
  })),
  ...guides.flatMap((g) =>
    guideCodeFences(g.content).map((code, i) => ({
      name: `guide-${g.id}-${i}`,
      code,
    })),
  ),
];

beforeAll(() => {
  execFileSync("npx", ["tsc", "-p", "tsconfig.build.json", "--outDir", OUT], { stdio: "pipe" });
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
    name: string;
    exports: Record<string, Record<string, string> | string>;
  };
  const outPkg = {
    name: pkg.name,
    type: "module",
    exports: Object.fromEntries(
      Object.entries(pkg.exports).map(([key, target]) => [
        key,
        typeof target === "string"
          ? target
          : Object.fromEntries(
              Object.entries(target).map(([condition, file]) => [
                condition,
                file.replace("./dist/", "./"),
              ]),
            ),
      ]),
    ),
  };
  writeFileSync(join(OUT, "package.json"), JSON.stringify(outPkg, null, 2));
  mkdirSync(join(PROJECT, "node_modules", pkg.name.split("/")[0]), { recursive: true });
  symlinkSync(OUT, join(PROJECT, "node_modules", pkg.name), "dir");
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
          noEmit: true,
        },
        include: ["consumer.ts", "readme-fence-*.ts", "guide-*.ts"],
      },
      null,
      2,
    ),
  );
  writeFileSync(join(PROJECT, "consumer.ts"), CONSUMER);
  // every docs fence compiles verbatim as its own module (4.1/4.2) —
  // named by source so a failing fence names the doc that rotted
  if (docFences.length === 0) {
    throw new Error("no docs fences extracted — README or guides lost their code");
  }
  for (const fence of docFences) {
    writeFileSync(join(PROJECT, `${fence.name}.ts`), fence.code);
  }
}, 240_000);

afterAll(() => rmSync(OUT, { recursive: true, force: true }));

describe("consumer compile gate", () => {
  it(
    "p_consumer_compile: ./components, ./core, ./spa's cast-free mount and the root dispatch compile in a fresh consumer",
    () => {
      expect(() =>
        execFileSync("npx", ["tsc", "-p", join(PROJECT, "tsconfig.json")], { stdio: "pipe" }),
      ).not.toThrow();
    },
    180_000,
  );

  it("p_consumer_docs_fences: the README quickstart and every guide's fences compile against the package", () => {
    // the extraction must have found the docs' runnable snippets: the
    // README quickstart fences and at least one fence per guide page
    expect(docFences.some((f) => f.name.startsWith("readme-fence-"))).toBe(true);
    for (const guide of guides) {
      expect(
        docFences.some((f) => f.name.startsWith(`guide-${guide.id}-`)),
        `guide ${guide.id} has no compiled fence`,
      ).toBe(true);
    }
    expect(() =>
      execFileSync("npx", ["tsc", "-p", join(PROJECT, "tsconfig.json")], { stdio: "pipe" }),
    ).not.toThrow();
  }, 180_000);
});
