// Purpose: the minimal DOM surface the canvas and dom backends attach
//   to — a stand-in element with the attributes, style, class list,
//   bounds and event listeners a mounted canvas exercises.
// Responsibilities: SimElement (attrs, style, classList,
//   getBoundingClientRect, addEventListener, dispatchEvent, child
//   list), SimCanvas with width/height attrs, computedStyle returning
//   kebab-case computed values, and the SimEvent shape the tests
//   dispatch.
// Rationale: openspec/specs/backend-render/spec.md is the design authority. The
//   backends are headless-renderable (headless_render), so the DOM
//   touchpoints are kept to the slice the corpus names: the canvas
//   element's backing attributes and css size (dpr_scaled), its
//   computed touch-action (touch_action_none), its bounding rect for
//   view-space coordinates (input_forwarded), key and clipboard
//   events (key_normalisation, clipboard_service). Like the interop
//   wave's host stand-ins, the shim records what the backend writes —
//   the corpus semantics live in the backend, not the shim.

export interface SimRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// The DOM-ish events the backends listen for: pointer input, keyboard
// input and clipboard paste. The modifier flags and the button bitmask
// are optional raw passthroughs (tambor-hyw): the input normaliser
// threads them onto the corpus event's mods/down so components can
// tell Ctrl+A from plain a and drag from hover.
export interface SimEvent {
  type: "pointerdown" | "pointermove" | "pointerup" | "pointerleave" | "keydown" | "paste";
  pointerType?: string | undefined;
  clientX?: number | undefined;
  clientY?: number | undefined;
  key?: string | undefined;
  text?: string | undefined;
  ctrlKey?: boolean | undefined;
  metaKey?: boolean | undefined;
  shiftKey?: boolean | undefined;
  altKey?: boolean | undefined;
  buttons?: number | undefined;
}

type Listener = (ev: SimEvent) => void;

// The structural element seam (tambor-2v8): the shim's public surface as
// an interface. SimElement satisfies it; the real-DOM host adapter
// implements it over a live document. Element production is the
// parameterization point — DomBackend's createElement factory returns
// this, so the drawn tree can land anywhere the surface can mirror.
// (Deliberately NOT a type alias of SimElement: SimElement carries
// private state, so nothing outside the class could ever be assignable
// to it — the seam must be structural.)
export interface ElementLike {
  readonly tagName: string;
  readonly attrs: Record<string, string | number>;
  readonly style: Record<string, string>;
  readonly children: ElementLike[];
  textContent: string;
  readonly classList: {
    add(...names: string[]): void;
    remove(...names: string[]): void;
    contains(name: string): boolean;
  };
  getBoundingClientRect(): SimRect;
  addEventListener(type: string, fn: (ev: SimEvent) => void): void;
  removeEventListener(type: string, fn: (ev: SimEvent) => void): void;
  dispatch(ev: SimEvent): boolean;
  appendChild(child: ElementLike): ElementLike;
  insertBefore(child: ElementLike, ref: ElementLike | null): ElementLike;
  removeChild(child: ElementLike): ElementLike;
  setAttribute(name: string, value: string | number): void;
}

export class SimElement {
  readonly tagName: string;
  readonly attrs: Record<string, string | number> = {};
  readonly style: Record<string, string> = {};
  readonly children: SimElement[] = [];
  // the unique current parent, maintained by append/remove — the
  // keyed splice's adopt-in-place guard reads it (dom-reuse.ts
  // adoptOrAppend); real-DOM hosts carry the same field natively
  parentElement: SimElement | null = null;
  textContent = "";
  rect: SimRect = { x: 0, y: 0, width: 0, height: 0 };
  private listeners = new Map<string, Listener[]>();

  constructor(tagName: string) {
    this.tagName = tagName;
  }

  get classList(): {
    add(...names: string[]): void;
    remove(...names: string[]): void;
    contains(name: string): boolean;
  } {
    const names = new Set<string>();
    const current = this.attrs["class"];
    if (typeof current === "string")
      for (const n of current.split(/\s+/)) if (n) names.add(n);
    return {
      add: (...added) => {
        for (const n of added) names.add(n);
        this.attrs["class"] = [...names].join(" ");
      },
      remove: (...removed) => {
        for (const n of removed) names.delete(n);
        this.attrs["class"] = [...names].join(" ");
      },
      contains: (n) => names.has(n),
    };
  }

  getBoundingClientRect(): SimRect {
    return this.rect;
  }

  addEventListener(type: string, fn: Listener): this {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
    return this;
  }

  removeEventListener(type: string, fn: Listener): this {
    const list = this.listeners.get(type) ?? [];
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
    return this;
  }

  // Invoke the registered listeners of the event's type.
  dispatch(ev: SimEvent): boolean {
    const list = this.listeners.get(ev.type);
    if (!list) return false;
    for (const fn of [...list]) fn(ev);
    return true;
  }

  appendChild(child: SimElement): SimElement {
    // SimElement move semantics (the keyed splice reorders siblings):
    // appending a child this parent already holds MOVES it to the end —
    // drop the old slot first, or children[] double-counts moved rows
    // and positional bookkeeping (the keyed orphan sweep) reads
    // phantom entries. domhost mirrors this contract on the real DOM.
    const at = this.children.indexOf(child);
    if (at >= 0) this.children.splice(at, 1);
    if (child.parentElement !== null && child.parentElement !== this) {
      // the element was attached elsewhere: detach there first, the
      // real-DOM move does the same
      const old = child.parentElement.children.indexOf(child);
      if (old >= 0) child.parentElement.children.splice(old, 1);
    }
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  removeChild(child: SimElement): SimElement {
    const i = this.children.indexOf(child);
    if (i >= 0) this.children.splice(i, 1);
    if (child.parentElement === this) child.parentElement = null;
    return child;
  }

  insertBefore(child: SimElement, ref: SimElement | null): SimElement {
    // move semantics mirror appendChild: detach from the old slot (here
    // or from another parent) before recording the insert
    if (child.parentElement !== null && child.parentElement !== this)
      child.parentElement.removeChild(child);
    else {
      const here = this.children.indexOf(child);
      if (here >= 0) this.children.splice(here, 1);
    }
    const at = ref === null ? this.children.length : this.children.indexOf(ref);
    if (at < 0) this.children.push(child);
    else this.children.splice(at, 0, child);
    child.parentElement = this;
    return child;
  }

  setAttribute(name: string, value: string | number): this {
    this.attrs[name] = value;
    return this;
  }
}

// A canvas element: the attrs the backing store is sized by.
export class SimCanvas extends SimElement {
  constructor() {
    super("canvas");
  }
}

export function createCanvas(): SimCanvas {
  return new SimCanvas();
}

// The computed style: the element's inline style with camelCase
// properties mapped to their kebab-case computed names.
export function computedStyle(el: SimElement): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(el.style)) {
    out[key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)] = value;
  }
  return out;
}
