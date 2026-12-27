// Purpose: a redraw must equal a fresh draw of the same view — the one
//   property every DOM reuse rule has to keep.
// Responsibilities: the smallest view for each way reuse has broken it
//   (shared container path, layer order of a kept container, content
//   taken out of a moved row), plus a seeded random sweep.
// Rationale: identity and keyed reuse are optimisations; drawn output may
//   never depend on what the previous frame happened to contain.

import { describe, expect, test } from "vitest";
import { DomBackend } from "../src/render/dom.ts";
import type { ElementLike } from "../src/render/domsim.ts";
import { keyed, label, on, translate, type Elem } from "../src/views/nodes.ts";

const HINT = {
  changes: { kind: "known", paths: [] },
  overlayNull: true,
  lane: [0, 0],
  scheme: "light",
} as const;

function tree(el: ElementLike): unknown {
  return [el.tagName, { ...el.style }, el.children.length > 0 ? el.children.map(tree) : el.textContent];
}

function expectRedraws(...frames: readonly Elem[]): void {
  const live = new DomBackend();
  for (const view of frames) {
    live.frameHint = HINT;
    live.draw(view);
    const fresh = new DomBackend();
    fresh.draw(view);
    expect(tree(live.root)).toEqual(tree(fresh.root));
  }
}

const row = (y: number, ...texts: string[]): Elem =>
  translate(0, y, on("mouse-down", () => [], texts.map((t) => label(t))));

describe("a redraw equals a fresh draw", () => {
  test("rows with a handler around a group all survive", () => {
    expectRedraws([row(0, "a"), row(20, "b"), row(40, "c")], [row(0, "a2"), row(20, "b2"), row(40, "c2")]);
  });

  test("something added after a group is drawn on top of it", () => {
    expectRedraws([[label("page")]], [[label("page")], label("popup")]);
  });

  test("a new first row does not empty the keyed row it pushes down", () => {
    const kept = row(0, "kept");
    expectRedraws([keyed("kept", kept)], [keyed("new", row(0, "new")), keyed("kept", kept)]);
  });

  test("random views, random edits", () => {
    let seed = 1;
    const pick = (n: number): number => {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      return (seed >>> 8) % n;
    };
    const node = (depth: number): Elem => {
      const kind = depth === 0 ? 0 : pick(4);
      if (kind === 0) return label(`t${pick(1000)}`);
      if (kind === 1) return translate(pick(9), pick(9), node(depth - 1));
      const kids = Array.from({ length: 1 + pick(3) }, () => node(depth - 1));
      return kind === 2 ? kids : on("mouse-down", () => [], ...kids);
    };
    for (let run = 0; run < 400; run++) {
      let kids = Array.from({ length: 3 }, () => node(2));
      const frames: Elem[] = [];
      for (let f = 0; f < 4; f++) {
        frames.push(kids.map((k, i) => (Array.isArray(k) ? k : keyed(`k${i}`, k))));
        kids = [...kids];
        kids.splice(pick(kids.length + 1), pick(2), node(2));
        if (pick(2) === 0) kids.reverse();
      }
      expectRedraws(...frames);
    }
  });
});
