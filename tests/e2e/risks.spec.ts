// Purpose: the named-risk probes (tambor-y9d.4, F05 brief) — the five
//   real-browser risks the session repo named for the gallery: the
//   keep-node swap carrying a live textarea across re-derivation,
//   focus restoration via data-id, slider drag on touch, small screens
//   (380px) and dark-mode tokens.
// Responsibilities: each risk is scripted against its IDEAL behavior;
//   where the risk is real (the current wire cannot pass it) the test
//   carries a test.fail annotation naming the recorded finding — the
//   suite stays green, the failure is on record, and if the corpus
//   later fixes the wire the test flips to a red "unexpectedly
//   passed". Passing tests assert the behavior that does work (touch
//   taps on the slider track).
// Rationale: this is the HITL lane — findings need human review, not
//   green-washing. The annotations carry the finding text the reviewer
//   reads (bd comment tambor-y9d.4 lists the same findings).

import { expect, test, type Page } from "@playwright/test";
import { parseColor } from "./audit-color.ts";
import type { Locator } from "@playwright/test";
import {
  clickDrawnText,
  drawnText,
  open,
  settleFrames,
  shot,
} from "./drive.ts";

// The todo demo's new-todo textarea is keyed as the "new-todo" focus
// anchor (keyed_rows): the click locates its live drawn box, never a
// hand-pinned view-space point — the host measures real text, so the
// button is ~87 px wide and a pinned point lands on the button.

/** A viewport-space box. */
interface AnchorBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** True when the box starts on-screen and hangs past the viewport's
 * bottom fold (the drawn world grew past the stage). */
function pastFold(box: AnchorBox, viewport: { height: number }): boolean {
  return box.y >= 0 && box.y + box.height > viewport.height;
}

/** The anchor's drawn extent in view — the viewport-space union box of
 * the anchor element and everything it draws (string form: the callback
 * runs in the browser and the repo tsconfig has no DOM lib), since
 * corpus wrappers are zero-size absolute containers. When the extent is
 * pastFold the window scrolls by the measured delta, like a real
 * visitor scrolls before clicking, and the box re-reads. */
async function anchorBoxInView(page: Page, id: string): Promise<AnchorBox> {
  const script =
    `(() => {
      const el = document.querySelector('#demo [data-id="${id}"]');
      if (el === null) return null;
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (const e of [el, ...el.querySelectorAll("*")]) {
        const b = e.getBoundingClientRect();
        if (b.width > 0 && b.height > 0) {
          x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y);
          x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height);
        }
      }
      return x1 === Infinity ? null : { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    })()`;
  let box = (await page.evaluate(script)) as AnchorBox | null;
  const viewport = page.viewportSize();
  if (viewport !== null && box !== null && pastFold(box, viewport)) {
    await page.evaluate(
      `window.scrollBy(0, ${box.y + box.height / 2 - viewport.height / 2})`,
    );
    await settleFrames(page);
    box = (await page.evaluate(script)) as AnchorBox | null;
  }
  if (box === null) throw new Error(`no drawn anchor extent: ${id}`);
  return box;
}

/** Click a keyed drawn element at the centre of its drawn extent,
 * routed the same way clickDrawnText routes: the data-id anchor
 * (keyed_anchor) locates the element the app declared, so a
 * coordinate-driven test never hand-pins a view-space point against
 * the host's real metrics. */
export async function clickAnchor(page: Page, id: string): Promise<void> {
  const locate = (): Locator =>
    page.locator(`#demo [data-id="${id}"]`).last();
  await locate().waitFor({ state: "attached" });
  await settleFrames(page);
  const box = await anchorBoxInView(page, id);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await settleFrames(page);
}

// The count of drawn delete-X red rectangles: 2 per todo row.
async function redRows(page: Page): Promise<number> {
  return page.locator('#demo > div div[style*="rgb(255, 0, 0)"]').count();
}

// The computed body ink: the shell CSS declares the --tambor-* palette
// and switches it on the prefers-color-scheme media query, so these are
// the resolved values a visitor actually sees (string body: the repo
// tsconfig has no DOM lib).
async function bodyInk(
  page: Page,
): Promise<{ background: string; foreground: string }> {
  return (await page.evaluate(
    `(() => {
      const cs = getComputedStyle(document.body);
      return { background: cs.backgroundColor, foreground: cs.color };
    })()`,
  )) as { background: string; foreground: string };
}

// The WCAG 2.x sRGB linearisation of one 0..255 channel.
function linearChannel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

// WCAG 2.x relative luminance of a computed rgb() color; parseColor
// (audit-color.ts) owns the string form the browser returns.
function luminanceOf(style: string): number {
  const rgb = parseColor(style);
  if (rgb === null) throw new Error(`unparsed computed color: ${style}`);
  return (
    0.2126 * linearChannel(rgb[0]) +
    0.7152 * linearChannel(rgb[1]) +
    0.0722 * linearChannel(rgb[2])
  );
}

test.describe("risk: keep-node swap / live textarea (todo)", () => {
  // RESOLVED (tambor-0ac8): the todo demo installs the textarea effect
  // map and the mount's request-focus, and the click lands on the keyed
  // anchor element — so the SPA wire focuses the textarea and typing
  // edits the scratch (keys_need_focus). The earlier pin clicked the
  // Add Todo button (87 px wide under the fixture's real metrics) and
  // the recorded finding mistook that stray empty add for a dropped
  // request-focus.
  test("typing into the new-todo textarea edits the scratch and survives redraws", async ({
    page,
  }) => {
    await open(page);
    await clickAnchor(page, "new-todo");
    await page.keyboard.type("hello");
    // the redraw round trip (any click re-draws) must carry the typed
    // scratch — the keep-node property
    await clickDrawnText(page, "Add Todo");
    expect(await drawnText(page)).toContain("hello");
  });

  // RESOLVED (tambor-0ac8): the anchor click actually focuses the
  // textarea now — the earlier pass was vacuous (the pinned point hit
  // the Add Todo button and its empty add produced the expected eight
  // rects without any typed text).
  test("Enter in the new-todo textarea appends the typed todo", async ({
    page,
  }) => {
    await open(page);
    await clickAnchor(page, "new-todo");
    await page.keyboard.type("hello");
    await page.keyboard.press("Enter");
    // the add's repaint lands on the next animation frame (add-frame-
    // coalescing task 1.5) — settle before counting the drawn rows
    await settleFrames(page);
    expect(await redRows(page)).toBe(8);
  });

  // RESOLVED (tambor-0ac8): keyed wrappers anchor their built element
  // with the declared key as data-id (keyed_anchor), and the todo rows
  // are keyed by id (keyed_rows) — the drawn tree carries anchors.
  test("the drawn tree carries data-id anchors for focus restoration", async ({
    page,
  }) => {
    await open(page);
    // string form: the callback runs in the browser and the repo
    // tsconfig has no DOM lib (lib-free core by design)
    const anchored = await page.evaluate(
      "document.querySelectorAll('[data-id]').length",
    );
    expect(anchored).toBeGreaterThan(0);
  });
});

test.describe("risk: slider touch tap (works)", () => {
  // PASSES: a touch tap on the track is a pointerdown — the value maps
  // from the tap position (slider_gesture's down update). Asserted on
  // the touch project through CDP touch events (real touch synthesis).
  test("touch tap on the track maps the value", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-380", "touch project only");
    await open(page);
    await page.getByRole("button", { name: "logo" }).click();
    for (let i = 0; i < 3; i++) {
      await clickDrawnText(page, "Run");
    }
    // the track: the 150-wide absolute div in the LIVE drawn DOM
    // (tambor-0rp: real metrics live in the bundle, not in a node-side
    // replay — DOM ground truth is the only honest coordinate source)
    const track = page.locator('#demo div[style*="width: 150px"]').last();
    const box = await track.boundingBox();
    if (box === null) throw new Error("slider track has no box");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: box.x + 35, y: box.y + box.height / 2 }],
    });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    expect(await drawnText(page)).toContain("0/3");
  });
});

test.describe("risk: slider drag tracking", () => {
  // Every value update re-derives the logo world, shifting the layout
  // under the pointer mid-drag. Tracking survives it: the surface
  // captures the pointer, and the backend follows each pointermove with
  // a mouse-move-global, which reaches the slider wherever the track
  // has moved to (slider_pointer_capture) and is mapped by x alone.
  test("a full pointer drag tracks the value to its endpoint", async ({
    page,
  }) => {
    await open(page);
    await page.getByRole("button", { name: "logo" }).click();
    for (let i = 0; i < 3; i++) {
      await clickDrawnText(page, "Run");
    }
    // the track: the 150-wide absolute div in the LIVE drawn DOM
    const track = page.locator('#demo div[style*="width: 150px"]').last();
    const tbox = await track.boundingBox();
    if (tbox === null) throw new Error("slider track has no box");
    await page.mouse.move(tbox.x + 35, tbox.y + tbox.height / 2);
    await page.mouse.down();
    await page.mouse.move(tbox.x + tbox.width - 35, tbox.y + tbox.height / 2, { steps: 8 });
    await page.mouse.up();
    // the drag endpoint (centre+40 → local 115 → value 2)
    expect(await drawnText(page)).toContain("2/3");
  });
});

test.describe("risk: small screens (380px)", () => {
  test("no horizontal overflow on desktop", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "desktop control");
    await open(page);
    const [scrollWidth, clientWidth] = (await page.evaluate(
      "(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])()",
    )) as readonly [number, number];
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});

test.describe("small screens at 380px", () => {
  // Was a recorded expected-fail (~8px nav overflow). add-demo-visual-
  // polish task 5.2 replaced the fixture blurb's fixed width with
  // max-width and centred the stage, so the page no longer widens; the
  // check stays as a regular regression guard.
  test("no horizontal overflow at 380px", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-380", "380px project only");
    await open(page);
    const [scrollWidth, clientWidth] = (await page.evaluate(
      "(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])()",
    )) as readonly [number, number];
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});

test.describe("risk: dark-mode tokens", () => {
  test.use({ colorScheme: "dark" });

  test("dark screenshots of the todo and logo demos", async ({
    page,
  }, testInfo) => {
    await open(page);
    await shot(page, "todo-dark", testInfo.project.name);
    await page.getByRole("button", { name: "logo" }).click();
    await shot(page, "logo-dark", testInfo.project.name);
    // the emulation itself is in force (the page sees the dark scheme)
    const scheme = await page.evaluate(
      'window.matchMedia("(prefers-color-scheme: dark)").matches',
    );
    expect(scheme).toBe(true);
  });
});

test.describe("risk: dark-mode tokens are consumed", () => {
  test.use({ colorScheme: "dark" });

  // The shell palette is CSS (the media query paints it), and the drawn
  // demos read the ambient matcher live, so emulating dark must change
  // what is painted, not just what matchMedia reports. Both comparisons
  // are fresh pages under their own media emulation.
  test("emulated dark repaints the body and inverts the ink", async ({
    page,
  }) => {
    await open(page);
    const dark = await bodyInk(page);
    await page.emulateMedia({ colorScheme: "light" });
    await open(page);
    const light = await bodyInk(page);

    expect(dark.background).not.toBe(light.background);
    const darkBackground = luminanceOf(dark.background);
    expect(darkBackground).toBeLessThan(0.2);
    expect(luminanceOf(dark.foreground)).toBeGreaterThan(darkBackground);
    // the light run stays the readable light shell (the fallback story)
    expect(luminanceOf(light.background)).toBeGreaterThan(0.2);
    expect(luminanceOf(light.foreground)).toBeLessThan(
      luminanceOf(light.background),
    );
  });
});

test.describe("touch targets", () => {
  // Was a recorded expected-fail (native buttons ~21px tall). The
  // corpus button_bounds floor (max(label + 12, 44) per axis, task 2 of
  // add-demo-visual-polish) and the shell nav's 44px minimum landed, so
  // every native button now meets the floor; the check stays as a
  // regular regression guard.
  test("every native button meets the 44px touch-target floor", async ({
    page,
  }) => {
    await open(page);
    const sizes = (await page.evaluate(
      `Array.from(document.querySelectorAll("nav button, #demo > div button"))
        .map((b) => {
          const r = b.getBoundingClientRect();
          return { w: r.width, h: r.height };
        })`,
    )) as readonly { w: number; h: number }[];
    expect(sizes.length).toBeGreaterThan(0);
    for (const s of sizes) {
      expect(Math.min(s.w, s.h)).toBeGreaterThanOrEqual(44);
    }
  });
});
