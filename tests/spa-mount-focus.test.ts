// @vitest-environment jsdom
// Purpose: two SPA mounts on one page keep their focus to themselves.
// Responsibilities: verify each mount's installed request-focus focuses
//   its own surface, and unmounting one leaves the other's in place.
// Rationale: request-focus is mount wiring (spa/focus.ts); split from
//   spa-mount.test.ts to keep both small.

import { expect, it } from "vitest";

import type { SpaHandle } from "../src/spa/mount.ts";
import { mountSpa } from "../apps/gallery/todo-spa.ts";
import { select } from "../src/effects/paths.ts";
import { FOCUS_PATH } from "../src/app/top.ts";
import type { HostDoc } from "../src/interop/domhost.ts";
import { NEXT_TEXT_PATH } from "../apps/examples/todo/todo.ts";

it("two mounts on one page each focus their own surface", () => {
  const doc = (globalThis as { document?: unknown }).document as HostDoc;
  const mountOne = (): SpaHandle => {
    const container = doc.createElement("div");
    doc.body.appendChild(container);
    return mountSpa(doc, container);
  };
  const first = mountOne();
  const second = mountOne();
  const documentRef = doc as unknown as { activeElement?: unknown };

  first.app.dispatch(["request-focus", NEXT_TEXT_PATH]);
  expect(documentRef.activeElement).toBe(first.surface.host);
  expect(select(second.app.getState(), FOCUS_PATH)).toBeUndefined();

  second.app.dispatch(["request-focus", NEXT_TEXT_PATH]);
  expect(documentRef.activeElement).toBe(second.surface.host);

  // unmounting one leaves the other's effect in place
  second.unmount();
  first.app.dispatch(["request-focus", NEXT_TEXT_PATH]);
  expect(documentRef.activeElement).toBe(first.surface.host);
  first.unmount();
});
