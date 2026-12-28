# tambor

[![npm](https://img.shields.io/npm/v/@charly-vibes/tambor)](https://www.npmjs.com/package/@charly-vibes/tambor)
[![Publish to npm](https://github.com/charly-vibes/tambor/actions/workflows/npm-publish.yml/badge.svg)](https://github.com/charly-vibes/tambor/actions/workflows/npm-publish.yml)

**tambor** is a strict-TypeScript, mobile-first UI library. UI is a pure
function of state: views are plain immutable values, event handlers are pure
functions that return effects, and components edit parent state only through
derived paths. The typed core closes `app.dispatch` to each app's declared
effect union — an undeclared effect, or a value written through a path whose
focus does not match, is a compile-time type error; at run time the default
strict profile throws on an unknown effect or a path that addresses nothing,
before any state change applies. It is a port of the Clojure library
[phronmophobic/membrane](https://github.com/phronmophobic/membrane), which
serves as the acceptance baseline (see [TRACEABILITY.md](TRACEABILITY.md)).

**Live demo:** <https://charly-vibes.github.io/tambor/> — every element is
drawn by the corpus backend through a real-DOM host adapter (labels are
selectable text, buttons render as real, focusable `<button>`s — keyboard
`click`-activation is not wired yet; the accessibility model lands with
tambor-2ep). AI agents: start from
[`ai/llms.txt`](https://charly-vibes.github.io/tambor/ai/llms.txt) (generated
from the spec corpus, one page per spec). The API reference is generated from
the emitted declarations (`npm run api-docs` →
[docs/api](https://charly-vibes.github.io/tambor/api/)).

## Install

```sh
npm install @charly-vibes/tambor
```

ESM-only, zero runtime dependencies. Subpath exports: `@charly-vibes/tambor` (everything), `…/core` (DOM-free core: model, paths, typed effect dispatch, events, layout), `…/components` (the component set + `defineComponent`/`call`/`render` + effect and ref maps), `…/spa` (browser mounting), `…/dom` (real-DOM host adapter).

What you ship: the counter app below — state, view, effects, dispatcher on
`…/core` — bundles to <!-- stamp:core-size -->19.4 kB (7.1 kB gz)<!-- /stamp:core-size -->
minified ESM; adding the `…/spa` mount brings it to
<!-- stamp:mount-size -->59.3 kB (20.3 kB gz)<!-- /stamp:mount-size --> (per entry,
measured from the emitted package; the demo-PWA artifact is a demo, not a
library fact).

## Quickstart

Plain data in, plain values out — no classes, no `this`. A counter from
scratch; this exact code compiles in CI against the published package:

```ts
import { key, label, makeApp, root, verticalLayout, button, type EffectContext, type Path } from "@charly-vibes/tambor/core";
import { mount } from "@charly-vibes/tambor/spa";

// 1. state is a plain interface; a typed path narrows to the property type
interface CounterState {
  readonly n: number;
}
const $n: Path<CounterState, number> = key(root<CounterState>(), "n");

// 2. effects are data: the map's argument types close app.dispatch to
//    exactly these effects (an undeclared effect is a compile error)
const effects = {
  add: (_ctx: EffectContext, path: Path<CounterState>, by: number) => [
    ["update", path, (n: number) => n + by],
  ],
};

// 3. the view is a pure function of state
const app = makeApp<CounterState>({
  state: { n: 0 },
  effects,
  view: (s) =>
    verticalLayout([label(`count ${s.n}`), button("+1", () => [["add", $n, 1]])]),
});
app.dispatch(["add", $n, 1]);

// 4. mount it: real Document/HTMLElement, no casts; size defaults to
//    "container" (ResizeObserver with a static-box fallback)
mount(document, document.getElementById("app")!, () => app);
```

An effect is data: `(ctx, ...args)` returns the follow-up effects to
apply, and `ctx.later(effects)` applies more after the current dispatch
(a worker reply, a timer):

```ts
import type { EffectContext } from "@charly-vibes/tambor/core";

const effects = {
  save: (ctx: EffectContext) => {
    void Promise.resolve().then(() =>
      ctx.later([["set", [["keypath", "saved"]], true]]),
    );
  },
};
```

Strict by default: an unknown effect type, an unknown node tag, or a path
that addresses nothing throws before any state change applies — the batch
rolls back whole. `makeApp({ profile: "membrane" })` reports and skips
instead. Compile-time safety comes from the typed core (`makeApp` closes
dispatch to the app's effect union and typed paths), not from a runtime
validator.

The step-by-step tutorial (from-scratch counter), the how-tos and the
explanations live in the guides registry
([`apps/docs/content/guides.ts`](apps/docs/content/guides.ts)); every guide
snippet compiles in CI against the package
(`tests/surface-consumer-compile.test.ts`). Run the SPA locally:

    npm ci
    npm run build:spa        # esbuild → demo-dist/ (minified + chunked, ESM, no runtime deps; PWA shell incl.)
    npx serve .              # then open http://localhost:3000

Or run the test suite:

    npm test                 # vitest: components, events, render, spa mount

## When NOT to use tambor

- **You want a mature, production UI toolkit today.** tambor is pre-1.0 with
  an incomplete component set; use [membrane](https://github.com/phronmophobic/membrane)
  itself (Clojure) or an established TS framework.
- **You need DOM ecosystem interop** (CSS frameworks, web components,
  third-party widgets). tambor renders through swappable backends; the real-DOM
  adapter draws simple elements only.
- **You want declarative diffing/reactivity per frame.** tambor re-derives the
  whole view from state; there is no virtual-DOM or fine-grained signal layer.

Choose tambor when you want membrane's pure-data UI model on TypeScript, or a
specification-first corpus (every behavior a linted, contract-bound spec row;
model checking is exploration-only — properties are proptest scaffolds, not
executed tests) as the base for a port.

## Glossary

| Term | Meaning |
|---|---|
| corpus | the specodelic spec set in `openspec/specs/` — the single source of truth, dual-format markdown |
| contract | a derived `.toml` under `.espectacular/` binding one spec property to its test entry (`ah sync` generates it) |
| scaffold | a generated Rust proptest stub (`todo_predicate!`) awaiting executable translation to vitest/fast-check |
| pretender | structural/complexity gate tool run in pre-commit and CI |
| testaruda | test-selection → run → ingest → calibrate loop driven by git-tracked changes |
| intent | the top-level EARS requirement row of a spec file (`kind: intent`) |

## Repository layout

    openspec/specs/    the spec corpus (<!-- stamp:spec-count -->34<!-- /stamp:spec-count --> corpus specs — edit here, gates enforce the rest)
    src/               strict-TypeScript implementation (core is DOM-free)
    src/spa/           public browser mount and its seams
    apps/              gallery, docs site, examples and bench scenes (not published)
    docs/api/          generated API reference (npm run api-docs; TypeDoc over dist/*.d.ts)
    tests/             vitest suite
    tools/             stamp/gen/scaffold-debt scripts and the architecture guards
    TRACEABILITY.md    membrane test/example → spec property mapping
    EVALUATION.md      research spike: using tambor from squint/ClojureScript

## Contributing — spec → test correspondence

Single-tree authoring: the corpus IS the openspec tree
(`openspec/specs/<name>/spec.md`, self-contained `## Requirements` mirror).
`ah sync` derives one contract per property; contracts bind to proptest
scaffolds via `tools/scaffold-check.sh` until the executable suite lands.

The full loop for a spec change:

    # 1. edit openspec/specs/<name>/spec.md (rows, constraints, properties,
    #    Requirements mirror)
    spk lint openspec/specs && spk graph openspec/specs
    spk compile openspec/specs      # regenerate *_props.rs scaffolds
    ah sync                         # derive/refresh contracts
    # 2. wire any new contract: append [[tests.shell]] scaffold binding
    #    (copy the pattern from an existing .espectacular/<spec>/*.toml)
    ah check --run-tests            # verify all <!-- stamp:contract-count -->563 contracts<!-- /stamp:contract-count -->

Enforcement (hard gates in `lefthook.yml`, mirrored in CI):

- pre-commit: `ah check`, pretender, testaruda doctor, **contract-drift
  gate** (`ah sync --check`)
- pre-push: `ah check --run-tests`, pretender (full), testaruda exec, and a
  non-blocking **scaffold-debt report** (`tools/scaffold-debt.sh`) counting
  the `todo_predicate!` stubs still awaiting executable translation

specodelic is pinned at `<!-- stamp:spk-version -->0.7.0<!-- /stamp:spk-version -->` (`versions.ddl.toml` is
the source of truth; `verify` is not implemented in specodelic 0.7.0, so
properties are proptest scaffolds, not executed tests; model-check is
exploration-only).

Edits go straight to `openspec/specs/` — it is the authored corpus, there is
no separate deployed copy (tambor-41q retired the `specs/` flat corpus and
`tools/deploy_specs.py`).

## Browser SPA (tambor-2v8 + tambor-e2y)

The SPA runs on the real-DOM host adapter: every element is drawn by the
corpus `DomBackend` through `src/interop/domhost.ts` (the structural
`ElementLike` seam — no `lib.dom` in core). Input stays corpus-native:
events route through the surface → `dispatch` → `makeApp`'s registry-aware
dispatcher, then the tree re-draws from the app view. The browser mount is
`mount(document, el, app, { size?, mode? })` (`…/spa`, documented in the
generated API reference) and jsdom-tested (`tests/spa-mount.test.ts`).
Deployed automatically by `.github/workflows/deploy-pages.yml` on every push
touching the SPA.
