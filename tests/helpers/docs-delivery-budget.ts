// Purpose: the docs-bundle-delivery budget seam (add-docs-site task
//   10.1, C-1 review resolution) — the SINGLE home for the initial
//   docs shell's gzip ceiling and its measurement walk, imported by the
//   delivery RED test AND by scripts/build-spa.mjs (which asserts the
//   recorded baseline after the metafile write, design D6). The build
//   loads this .ts seam natively (node >= 23.6 type stripping; CI pins
//   node 24); vitest resolves it like any test helper.
// Responsibilities: export DOCS_SHELL_GZIP_CEILING_BYTES and
//   measuredDocsShellGzip(entry, outputs) — the static-closure gzip
//   sum plus the docs index.html, the exact accounting both gates share.
// Rationale: design D6 — the docs shell stays within an explicit gzip
//   budget. Before this seam, build script and test each hardcoded
//   30132 and walked the metafile with their own twin traversal; a
//   drift would silently weaken or hard-break the gate (C-1: one
//   source, one measured number, one walk).

// @ts-expect-error node builtin (tsconfig types exclude node)
import { readFileSync } from "node:fs";
// @ts-expect-error node builtin (tsconfig types exclude node)
import { gzipSync } from "node:zlib";

import { staticClosure, type MetaOutputs } from "./metafile.ts";

// Initial docs shell gzip ceiling: the recorded baseline — task 10.2
// measured 30132 B (the demo shell's 38.6 KB gzip was the "until
// measured" placeholder per design D6); re-recorded 2026-11-09 to
// 30267 B after the review-fix wave moved the embed host onto the
// drawn slot (apps/docs/embeds.ts slotBox disambiguation); re-recorded
// 2026-11-16 to 31495 B after tambor-v3s made the docs entry await the
// shell font before view construction (whenHostFontsReady), the button
// text now inherits the measured font, and the docs shell gained the
// @font-face declaration; re-recorded 2026-11-16 to 31584 B after
// add-spa-test-seams added the query-string boot selection and the
// opt-in debug snapshot to the SPA entry the docs bundle shares; the
// same change's pre-commit complexity split (helpers extracted from
// mountAvailable/mount helpers) re-measured at 31596 B; re-recorded
// 2026-11-18 to 31599 B after add-demo-visual-polish D2 floored
// button_bounds at 44px/axis (the shared geometry helper adds ~3 B
// gzipped to the shared bundle); re-recorded 2026-11-21 to 34309 B
// against the in-flight working tree (the tambor-ilc sw change itself
// is outside the docs entry's static closure — sw.js is a standalone
// entry with no importers — so this bump comes from other spa edits
// riding the same build); re-recorded 2026-11-21 again to 34464 B for
// add-frame-coalescing (tambor-bva): the mount-boundary coalescer,
// wireSurface paint seam, and boot-selection mode parsing ship in the
// shared spa bundle the docs shell loads (mount.ts is the npm ./spa
// subpath and initial chunk by design, add-spa-delivery); re-recorded
// 2026-11-21 once more to 34490 B for the RO5U fixes (unmount drop
// guard on the coalescer rides the same shared bundle); re-recorded
// re-recorded 2026-11-23 to 34844 B for the ChangeSet/DispatchCommit
// publication + App.subscribe (§1/§2 of the same change, shared
// effects/dispatch chunk); re-recorded 2026-11-23 again to 35588 B for
// §3/§4 (whole-view short-circuit, per-child identity reuse machinery,
// and the opt-in counters riding the shared dom chunk); re-recorded
// 2026-11-23 to 35805 B for the RO5U fixes (throw isolation, counter
// miss-only semantics, subscribe-optional plumbing); re-recorded
// 2026-11-23 to 35874 B after the pretender-gate module splits (mount-wire/
// mount-debug/mount-counters/dom-reuse/dom-fill extraction — same code,
// different chunk boundaries); re-recorded 2026-11-24 to 35927 B for
// add-keyed-dom-reconciliation §1 (the keyed declaration helpers ship
// through the views barrel into the shared chunk); re-recorded
// 2026-11-24 again to 36186 B for the §1.5 RO5U fix (Elem admits the
// keyed wrapper + geometry read-through entries in the origin/bounds/
// children/makeNode tables); re-recorded 2026-11-24 to 36187 B when
// the B2 bench vehicle gained the insert-first op (keyed-table band3);
// re-recorded 2026-11-24 to 36709 B for §2 painter wiring (keyed
// records through BuildCtx, buildArrayChildren + reconcile plan
// consumption in the shared dom chunk); re-recorded 2026-11-24 to
// 36937 B for §3 the by-key state-path navigator (paths-walk-keyed
// handler in the shared effects chunk); re-recorded 2026-11-24 to
// 36950 B for the §3 tidy split (matchIndexAndCount helper — same
// code, different function shapes); re-recorded 2026-11-24 to 36951 B
// for §4 createSelector (the selector in the shared memo chunk);
// re-recorded 2026-11-24 to 37321 B for the §5.1 focus demo + orphan
// sweep (keyed focus list entry + placeKeyedChildren/keyedPlan/
// refreshKeyedPos helpers in the keyed render chunk); re-recorded
// 2026-11-24 to 37558 B for the §5.2 B2 bench demo wiring (keyed-table
// keyed rows + manual stack accumulate — keyed at the array's top
// level, the demo the bench churn scenario drives); re-recorded
// 2026-11-24 to 37597 B for the §5.2 churn floor: ElementLike/
// HostElement insertBefore (domsim + domhost move semantics), the
// keyed order pass (order-exact minimal-move placement) and the kept-
// box same-parent append guard; re-recorded 2026-11-24 to 37631 B for
// the tambor-4ny fix (withKeyedSegment path scoping: keyedPath is a
// mutable stack and every wrapper painter scopes its child builds, so
// array index-paths carry their full structural chain — the scoping
// calls + stack bookkeeping ride the shared dom chunk); re-recorded
// 2026-11-24 again to 37637 B for the gate-driven module splits
// (reconcile.ts + dom-painters-svg.ts extraction — same code, new
// chunk boundaries in the shared dom chunk); re-recorded 2026-11-24
// once more to 37638 B for the second pretender-driven split wave
// (spa/inspector.ts wireGalleryInspector decomposition, d257881-era
// render splits riding the shared chunks — CI's node-24 zlib measures
// the shell at 37638 B where the local node-26 zlib lands a byte
// lower, so the recorded baseline is the CI measurement); re-recorded
// 2026-11-24 again to 37642 B for the tambor-bc2 spec delta (the
// row_visuals AA-floor rationale rides the generated components.select
// content in the docs entry's closure; measured under mise node@24 to
// match CI's zlib); re-recorded 2026-12-27 to 40195 B for the
// investigation wave (DOM parity painters for transforms, image and
// checkbox with their PNG encoder, the sibling-container redraw fix,
// global pointer moves, the checked select-row looks); again to
// 40835 B for the closed node union, context-owned measure and app
// disposal; again to 41564 B for transactional effects,
// then 41952 B for the exhaustive router and typed core API; then
// 47547 B for the tambor-0ac8 wave (the installable textarea effect
// map and the keyed data-id anchors ride the shared dom chunk the docs
// shell loads, and the in-flight editor/backend edits ride the same
// closure). Re-record
// ritual: when the docs entry or content ships a bigger
// measured shell — run the build, read the measured gzip the test
// reports, update THIS ONE constant, and run tools/stamp-docs.sh if
// the demo-dist total changed too (it stamps README/EVALUATION from
// the same metafile).
// re-recorded 2026-12-28 to 48473 B for consolidate-public-surface
// §2 (tasks 2.1-2.3): the mount renamed to mount(document, el, app,
// { size?, mode? }) — the size option’s ResizeObserver wiring, the
// static-box fallback and the mount-size seam module ride the shared
// spa chunk the docs shell loads.
// re-recorded 2026-12-28 to 48672 B for consolidate-public-surface §4
// (tasks 4.2/4.4): the shell registry always carries the api-reference
// nav row + loader (the TypeDoc page wired from the emitted
// declarations); measured 48671 B under local node-26 zlib and 48672 B
// under mise node@24 (CI's zlib) — recorded the CI measurement per the
// 37638 precedent.
// re-recorded 2026-12-28 to 48874 B for the tambor-3tq/tambor-xtc wave:
// the nav buttons carry the nav role ink, the page-path navigation
// check is structural (the dropdown's set now kicks the import) and the
// arrival batch is builtin path sets with the direct focus hook — all
// riding the docs entry closure; measured 48873 B under local node-26
// zlib, recorded +1 per the CI-zlib precedent.
export const DOCS_SHELL_GZIP_CEILING_BYTES = 48877;

// The measured shell gzip for a docs entry output: the gzip of every
// file in its static-import closure (shared chunks ride the initial
// load) plus demo-dist/docs/index.html — the same accounting
// scripts/build-spa.mjs asserts against the ceiling.
export function measuredDocsShellGzip(
  entry: string,
  outputs: MetaOutputs,
): number {
  let total = 0;
  for (const file of staticClosure(entry, outputs)) {
    total += gzipSync(readFileSync(file)).length;
  }
  return total + gzipSync(readFileSync("demo-dist/docs/index.html")).length;
}