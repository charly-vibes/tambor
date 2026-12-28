// Purpose: the real-DOM host adapter (tambor-2v8) — the bridge that lets
//   DomBackend build its element tree in a live document instead of the
//   domsim recording shim, so a tambor view can land in a browser.
// Responsibilities: RealDomElement implementing the SimElement surface
//   over a structural HostElement (attrs → setAttribute, style writes →
//   setProperty with kebab mapping, classList/textContent/
//   getBoundingClientRect delegation, appendChild nesting so the drawn
//   tree mirrors automatically); real-DOM events mapped to the SimEvent
//   shape on listener registration while dispatch() keeps invoking the
//   original listeners; realDomFactory — the createElement factory
//   handed to DomBackend via its new option.
// Rationale: openspec/specs/backend-render/spec.md stays the design
//   authority — draw semantics are untouched, only where elements come
//   from changes. The adapter is deliberately structural (HostDoc /
//   HostElement interfaces, no lib.dom) so core stays DOM-free and
//   jsdom satisfies the seams in tests; the SPA entry module is the
//   only place that hands over the real document. Like domsim, the
//   adapter records/mirrors what the backend writes — the corpus
//   semantics live in the backend, not here.

import type { SimEvent, SimRect } from "../render/domsim.ts";

// A shim-surface listener (what DomBackend registers on attach).
type ShimListener = (ev: SimEvent) => void;

// The document seam: only element creation is needed.
export interface HostDoc {
  createElement(tag: string): HostElement;
  // SVG elements live in the svg namespace — an HTML-document
  // createElement('svg') makes a non-rendering HTMLUnknownElement. The
  // dom painters emit inline svg for path/arc strokes (tambor-0rp), so
  // the adapter needs the namespaced constructor when the host has one.
  createElementNS?(namespace: string, tag: string): HostElement;
  body: HostElement;
  getElementById(id: string): HostElement | null;
  // The media-query seam (add-docs-site task 5.2): real browsers hang
  // matchMedia on the window (globalThis), NOT on the document, so this
  // optional document member exists for shims that route queries
  // through the doc (jsdom test doubles, structural hosts). Entries
  // therefore try this seam first, then the window's matchMedia, and
  // degrade to the light scheme through colorSchemePref's
  // undefined-or-null contract (ui/theme MediaQueryFn).
  matchMedia?(query: string): { matches: boolean } | undefined | null;
  // The font seams (tambor-v3s): the demo shell declares its font in
  // CSS, so measure must read the family/size the drawn spans inherit
  // instead of hardcoding a stack, and the browser entry waits for that
  // face before view construction. Both are optional — jsdom and the
  // structural host shims omit them and keep the unit/fallback path.
  // Computed styles read through getPropertyValue so the SAME shape is
  // what the public MountDoc seam declares (lib.dom's
  // CSSStyleDeclaration satisfies it).
  defaultView?: {
    getComputedStyle(el: HostElement): { getPropertyValue(name: string): string };
  };
  fonts?: { load(font: string): Promise<unknown>; ready?: Promise<unknown> };
}

// The public mount seam (consolidate-public-surface 2.1, design D1):
// minimal member sets — only what the mount itself touches — declared
// DOM-free with method bivariance so lib.dom Document and HTMLElement
// satisfy them WITHOUT casts while jsdom and the structural test doubles
// keep working. lib.dom's tree API is generic over Node
// (appendChild<T extends Node>(node: T): T), which no DOM-free interface
// can be satisfied with — the mount attaches and detaches its drawn root
// through insertAdjacentElement/remove, the one non-generic ops. The
// negative pins in tests/surface-consumer-compile.test.ts keep the
// member sets honest.
export interface MountElement {
  // the mount attaches its drawn root here (beforeend == appendChild)
  insertAdjacentElement(position: string, child: unknown): unknown;
  // the unmount detaches the drawn root (its parent is this element)
  remove?(): void;
  // the static box fallback: the container's own rect, read once
  getBoundingClientRect(): { width: number; height: number };
}

export interface MountDoc {
  createElement(tag: string): MountElement;
  // svg subtree elements (the dom painters' path/arc strokes) need the
  // namespaced constructor when the host has one (tambor-0rp)
  createElementNS?(namespace: string, tag: string): MountElement;
  // the label measure's computed-style seam (spa/font.ts); jsdom and
  // structural hosts omit it and keep the fallback face
  defaultView?: {
    getComputedStyle(el: MountElement): { getPropertyValue(name: string): string };
  } | null;
  // the font-ready seam (spa/font.ts) — optional like the doc seam's
  fonts?: { load(font: string): Promise<unknown>; ready?: Promise<unknown> };
}

// The structural element surface the adapter touches — a real DOM
// element (browser or jsdom) satisfies it without lib.dom types.
export interface HostElement {
  setAttribute(name: string, value: string): void;
  style: {
    setProperty(name: string, value: string): void;
    getPropertyValue(name: string): string;
  };
  classList: {
    add(...names: string[]): void;
    remove(...names: string[]): void;
    contains(name: string): boolean;
  };
  appendChild(child: HostElement): HostElement;
  insertBefore(child: HostElement, ref: HostElement | null): HostElement;
  removeChild(child: HostElement): HostElement;
  childNodes: Iterable<HostElement>;
  textContent: string;
  addEventListener(type: string, fn: (ev: unknown) => void): void;
  removeEventListener(type: string, fn: (ev: unknown) => void): void;
  dispatchEvent(ev: unknown): boolean;
  // The mount seam ops (consolidate-public-surface D1), shaped for
  // lib.dom assignability: the mount attaches/detaches its drawn root
  // on the caller's container through these.
  insertAdjacentElement(position: string, child: unknown): unknown;
  remove?(): void;
  // DOM focus: the input surface (tambor-huu tabindex) takes keyboard
  // focus through the host element (request-focus, tambor-e5n); the
  // structural interface stays DOM-free so it is optional
  focus?(): void;
  getBoundingClientRect(): {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  querySelectorAll(
    selectors: string,
  ): ArrayLike<HostElement> & Iterable<HostElement>;
}

// A real DOM event, read structurally (pointer/keyboard/clipboard).
// The modifier flags and button bitmask pass through so the input
// normaliser can build the corpus event's mods/down (tambor-hyw).
interface RawDomEvent {
  type?: unknown;
  clientX?: unknown;
  clientY?: unknown;
  key?: unknown;
  ctrlKey?: unknown;
  metaKey?: unknown;
  shiftKey?: unknown;
  altKey?: unknown;
  buttons?: unknown;
  pointerType?: unknown;
  clipboardData?: { getData(type: string): string } | null;
}

function num(v: unknown): number | undefined {
  return typeof v === "number" ? v : undefined;
}

function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function bool(v: unknown): boolean | undefined {
  return typeof v === "boolean" ? v : undefined;
}

// The event types attach() registers.
const SIM_TYPES: Readonly<Record<string, true>> = {
  "pointerdown": true,
  "pointermove": true,
  "pointerup": true,
  "pointerleave": true,
  "keydown": true,
  "paste": true,
};

// Narrow a real event's type string to the SimEvent union — the
// fallback is safe because attach() only registers the six known types.
function simType(v: string | undefined, fallback: string): SimEvent["type"] {
  return (v !== undefined && SIM_TYPES[v] === true ? v : fallback) as SimEvent["type"];
}

// camelCase → kebab-case so style writes land in real CSS.
function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

// The shim's public surface, implemented structurally — NOT by
// subclassing SimElement: its textContent/style/attrs are class fields,
// and instance own-properties would shadow the delegating accessors.
export class RealDomElement {
  readonly tagName: string;
  readonly attrs: Record<string, string | number>;
  readonly style: Record<string, string>;
  readonly children: RealDomElement[] = [];
  // the unique current parent, maintained by append/remove — the keyed
  // splice's adopt-in-place guard reads it (dom-reuse.ts adoptOrAppend)
  private parentRef: RealDomElement | null = null;
  rect: SimRect = { x: 0, y: 0, width: 0, height: 0 };
  readonly host: HostElement;
  private readonly byType = new Map<string, ShimListener[]>();
  private readonly wrapped = new Map<ShimListener, (ev: unknown) => void>();
  private readonly attrRecord = new Map<string, string | number>();

  constructor(tagName: string, doc: HostDoc) {
    this.tagName = tagName;
    // svg subtree elements need the svg namespace to render (the dom
    // painters emit path/arc strokes as inline svg — tambor-0rp)
    const SVG_NS = "http://www.w3.org/2000/svg";
    this.host =
      tagName === "svg" || tagName === "path"
        ? (doc.createElementNS?.(SVG_NS, tagName) ?? doc.createElement(tagName))
        : doc.createElement(tagName);
    // attrs: write-through proxy — buildImage writes el.attrs directly,
    // so every record write mirrors onto the host element.
    this.attrs = new Proxy({} as Record<string, string | number>, {
      set: (_t, key, value) => {
        const name = String(key);
        this.attrRecord.set(name, value);
        this.host.setAttribute(name, String(value));
        return true;
      },
      get: (_t, key) => this.attrRecord.get(String(key)),
    });
    // style: write-through proxy with kebab mapping (the backend writes
    // kebab names; camelCase writes still land correctly in real CSS).
    this.style = new Proxy({} as Record<string, string>, {
      set: (_t, key, value) => {
        const name = kebab(String(key));
        this.host.style.setProperty(name, String(value));
        return true;
      },
      get: (_t, key) => this.host.style.getPropertyValue(kebab(String(key))),
    });
  }

  get classList(): {
    add(...names: string[]): void;
    remove(...names: string[]): void;
    contains(name: string): boolean;
  } {
    return this.host.classList;
  }

  get textContent(): string {
    return this.host.textContent;
  }

  set textContent(value: string) {
    this.host.textContent = value;
  }

  getBoundingClientRect(): SimRect {
    const r = this.host.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }

  appendChild(child: RealDomElement): RealDomElement {
    // The shim's rebuild pattern is children.length = 0 then appends;
    // an append into an emptied array means the tree was rebuilt, so
    // the stale mirrored children come off the host first.
    if (this.children.length === 0) {
      for (const existing of [...this.host.childNodes]) {
        this.host.removeChild(existing);
      }
    }
    // SimElement move semantics (the keyed splice reorders siblings):
    // a real-DOM appendChild MOVES an existing child to the end, so the
    // mirror must drop the child's old slot before recording the append
    // — otherwise children[] double-counts moved rows and positional
    // bookkeeping (the keyed orphan sweep) reads phantom entries. The
    // same move detaches the child from a DIFFERENT mirrored parent.
    const at = this.children.indexOf(child);
    if (at >= 0) this.children.splice(at, 1);
    if (child.parentRef !== null && child.parentRef !== this) {
      const old = child.parentRef.children.indexOf(child);
      if (old >= 0) child.parentRef.children.splice(old, 1);
    }
    child.parentRef = this;
    this.children.push(child);
    this.host.appendChild(child.host);
    return child;
  }

  removeChild(child: RealDomElement): RealDomElement {
    const i = this.children.indexOf(child);
    if (i >= 0) this.children.splice(i, 1);
    if (child.parentRef === this) child.parentRef = null;
    this.host.removeChild(child.host);
    return child;
  }

  insertBefore(child: RealDomElement, ref: RealDomElement | null): RealDomElement {
    // move semantics mirror appendChild: detach from the old slot (here
    // or from another mirrored parent) before recording the insert
    if (child.parentRef !== null && child.parentRef !== this) {
      child.parentRef.removeChild(child);
    } else {
      const here = this.children.indexOf(child);
      if (here >= 0) this.children.splice(here, 1);
    }
    const at =
      ref === null ? this.children.length : this.children.indexOf(ref);
    if (at < 0) this.children.push(child);
    else this.children.splice(at, 0, child);
    child.parentRef = this;
    this.host.insertBefore(child.host, ref === null ? null : ref.host);
    return child;
  }

  // the unique current parent (see parentRef above)
  get parentElement(): RealDomElement | null {
    return this.parentRef;
  }

  setAttribute(name: string, value: string | number): this {
    this.attrs[name] = value;
    return this;
  }

  // Registration maps real DOM events to the SimEvent shape the
  // backend's forward() expects; dispatch() (the shim path) still
  // invokes the original listeners untouched.
  addEventListener(type: string, fn: ShimListener): this {
    const list = this.byType.get(type) ?? [];
    list.push(fn);
    this.byType.set(type, list);
    const wrapped = (raw: unknown): void => {
      const ev = raw as RawDomEvent;
      fn({
        type: simType(str(ev.type), type),
        clientX: num(ev.clientX),
        clientY: num(ev.clientY),
        key: str(ev.key),
        ctrlKey: bool(ev.ctrlKey),
        metaKey: bool(ev.metaKey),
        shiftKey: bool(ev.shiftKey),
        altKey: bool(ev.altKey),
        buttons: num(ev.buttons),
        pointerType: str(ev.pointerType),
        ...(ev.clipboardData ? { text: ev.clipboardData.getData("text") } : {}),
      });
    };
    this.wrapped.set(fn, wrapped);
    this.host.addEventListener(type, wrapped);
    return this;
  }

  removeEventListener(type: string, fn: ShimListener): this {
    const list = this.byType.get(type);
    if (list !== undefined) {
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    }
    const wrapped = this.wrapped.get(fn);
    if (wrapped !== undefined) {
      this.wrapped.delete(fn);
      this.host.removeEventListener(type, wrapped);
    }
    return this;
  }

  // Invoke the registered listeners of the event's type (shim path).
  dispatch(ev: SimEvent): boolean {
    const list = this.byType.get(ev.type);
    if (!list) return false;
    for (const fn of [...list]) fn(ev);
    return true;
  }
}

// The createElement factory handed to DomBackend's createElement option.
export function realDomFactory(doc: HostDoc): (tag: string) => RealDomElement {
  return (tag: string) => new RealDomElement(tag, doc);
}
