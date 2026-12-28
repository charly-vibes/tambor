/**
 * Purpose: the curated guide registry (add-docs-site task 9, rewritten by
 *   consolidate-public-surface 4.2) — the hand-written complement to the
 *   generated reference pages: typed TS data modules (D2, no new esbuild
 *   loader) conforming to one shape, declared here so the content check
 *   (check.ts), the build-time tool (tools/check_docs_content.mjs) and the
 *   nav consume them through a single seam.
 * Responsibilities: GuidePage — the shape every guide module conforms to
 *   (identity fields, the journey group every page must declare, the
 *   typed-link edge list, the prose body); guides — the exported registry.
 *   The quickstart is a from-scratch COUNTER tutorial (the todo-example
 *   walkthrough is gone); every page's prose carries at least one runnable
 *   ```ts code fence importing a public @charly-vibes/tambor entry — the
 *   substance check (checkGuideSubstance) requires it and
 *   tests/surface-consumer-compile.test.ts compiles every fence against
 *   the published package, so no guide can teach an unreachable import or
 *   code that does not type-check.
 * Rationale: D2 — guides are hand-written alongside the generated pages,
 *   typed with no new loader; guide→reference links are typed page ids
 *   resolved against the registry ∪ the other guide ids, and external
 *   http(s) URLs ride the link list into the CI-verified inventory (D8),
 *   so no new link syntax or runtime parser appears.
 */

/**
 * The narrative quadrant a guide page belongs to (D7): a quickstart is a
 * tutorial (one path to a working result, < 15 min), task-focused pages
 * are how-tos (one named task to a verifiable outcome), concept pages are
 * explanations (prerequisites stated upfront). The substance check
 * (checkGuideSubstance, check.ts) enforces each kind's evidence plus the
 * runnable-fence rule (4.2).
 */
export type GuideKind = "tutorial" | "how-to" | "explanation";

export interface GuidePage {
  readonly id: string;
  readonly title: string;
  readonly statement: string;
  readonly description: string;
  /**
   * The journey group the shell nav renders the page under (D7); a guide
   * declaring none fails the content check (checkGroups).
   */
  readonly group: string;
  /**
   * The typed-link edge list: page ids (generated or guide) plus any
   * external http(s) URLs — the content check resolves the ids and
   * extracts the URLs deterministically (D8), so prose can never rot
   * a link the check does not see.
   */
  readonly links: readonly string[];
  readonly content: string;
  // ── narrative-quadrant evidence (task 9.3/9.4) ────────────────────
  /** Which Diátaxis quadrant this page is; the check requires one. */
  readonly kind?: GuideKind;
  /**
   * Tutorial evidence: minutes to complete (a positive integer, at most
   * 15 — the quickstart bar) and the ids of the compiled sample modules
   * under apps/docs/samples/ the prose builds on (each id is a filename
   * stem: the sample lives at apps/docs/samples/<id>.ts).
   */
  readonly durationMinutes?: number;
  readonly snippets?: readonly string[];
  /** How-to evidence: the one named task and its verifiable outcome. */
  readonly task?: string;
  readonly outcome?: string;
  /** Explanation evidence: the prerequisites stated before concepts. */
  readonly prerequisites?: readonly string[];
}

/**
 * The registry (task 9.4, rewritten by 4.2): seven pages covering every
 * Diátaxis quadrant of D7 — one quickstart tutorial (getting-started),
 * three task-focused how-tos and two concept explanations (guides). Every
 * typed link resolves against the generated registry ∪ these guide ids;
 * no external URLs ride the link list.
 */

const QUICKSTART_GROUP = "getting-started";
const GUIDES_GROUP = "guides";

/**
 * The quickstart: one path to a working counter, completable in well
 * under fifteen minutes. The tutorial's fences are compiled in CI against
 * the package (consumer-compile gate); the whole app is the runnable
 * sample module apps/docs/samples/counter-app.ts (run() export).
 */
export const guides: readonly GuidePage[] = [
  {
    id: "quickstart",
    title: "Tutorial: a counter from scratch",
    statement:
      "Build a working counter from scratch — plain state, a typed path, effects as data, a pure view, the typed app — and mount it in a page, using only the packaged entries.",
    description:
      "One continuous path to a working result: every ```ts fence compiles in CI against @charly-vibes/tambor, and the whole app is the runnable sample apps/docs/samples/counter-app.ts.",
    group: QUICKSTART_GROUP,
    links: [
      "example.counter",
      "components.numeric",
      "effect.dispatch",
      "state.paths",
      "tambor",
      "how-to-compose-form",
      "how-to-drag-scroll",
    ],
    content:
      "# Tutorial: a counter from scratch\n\nYou will build a working counter from nothing — plain state, a typed path, an effect map, a pure view, the typed app — and mount it in a page. Every ```ts fence below is compiled in CI against the published @charly-vibes/tambor package (the consumer-compile gate), and the whole app is the runnable sample apps/docs/samples/counter-app.ts — its run() export builds and dispatches the finished counter. Total time: about twelve minutes.\n\n## 1. State is a plain interface\n\nThe counter's state is one number in a readonly interface — no classes, no this. A typed path narrows to the property type, so every effect written through it checks against number at compile time (state.paths):\n\n```ts\nimport { key, root, type Path } from '@charly-vibes/tambor/core';\n\ninterface CounterState {\n  readonly n: number;\n}\n\nconst $n: Path<CounterState, number> = key(root<CounterState>(), 'n');\n```\n\n## 2. Effects are data, the view is a function\n\nA handler never mutates state: it returns effect vectors — plain data the dispatcher applies in order, then repaints once (effect.dispatch). The effect map's argument types close app.dispatch to exactly these effects: an undeclared effect is a compile-time type error, and at run time the default strict profile throws on an unknown effect before any state change applies. The view is a pure function of state — the same definition runs on the canvas, DOM and text backends unchanged:\n\n```ts\nimport { key, label, makeApp, root, verticalLayout, button, type EffectContext, type Path } from '@charly-vibes/tambor/core';\n\ninterface CounterState {\n  readonly n: number;\n}\n\nconst $n: Path<CounterState, number> = key(root<CounterState>(), 'n');\n\n// the map's argument types close app.dispatch to this effect union\nconst effects = {\n  add: (_ctx: EffectContext, path: Path<CounterState>, by: number) => [\n    ['update', path, (n: number) => n + by],\n  ],\n};\n\n// the view is a pure function of state\nconst app = makeApp<CounterState>({\n  state: { n: 0 },\n  effects,\n  view: (s) =>\n    verticalLayout([label(`count ${s.n}`), button('+1', () => [['add', $n, 1]])]),\n});\n\napp.dispatch(['add', $n, 1]);\n```\n\nThe dispatch commits once or not at all: the update lands on $n, and the next view derivation shows count 1.\n\n## 3. Mount it\n\nmount takes the Document and element a page already has — no casts, jsdom included — and repaints on every dispatch. Without a size option the mount fits the container (ResizeObserver with a static-box fallback); an explicit [width, height] pins a deterministic box:\n\n```ts\nimport { mount } from '@charly-vibes/tambor/spa';\nimport { key, label, makeApp, root, verticalLayout, button, type EffectContext, type Path } from '@charly-vibes/tambor/core';\n\ninterface CounterState {\n  readonly n: number;\n}\n\nconst $n: Path<CounterState, number> = key(root<CounterState>(), 'n');\nconst effects = {\n  add: (_ctx: EffectContext, path: Path<CounterState>, by: number) => [\n    ['update', path, (n: number) => n + by],\n  ],\n};\n\nconst app = makeApp<CounterState>({\n  state: { n: 0 },\n  effects,\n  view: (s) =>\n    verticalLayout([label(`count ${s.n}`), button('+1', () => [['add', $n, 1]])]),\n});\n\nmount(document, document.getElementById('app')!, () => app, { size: [300, 300] });\n```\n\nThat is the whole framework: state, view, effect, dispatch, mount. The shipped counter component (components.numeric) is this same arc packaged — call(counter, { num: $num }) draws the minus/label/plus row and its numericEffects carry the inc and dec appliers. When you want inputs beyond a button, the form how-to continues from here.",
    kind: "tutorial",
    durationMinutes: 12,
    snippets: ["counter-app"],
  },
  {
    id: "how-to-compose-form",
    title: "How to compose a form that submits",
    statement:
      "Compose a one-named-task form: a text entry beside a submit button whose pointer-down returns the submit effects.",
    description:
      "A minimal form: a textarea bound to a state path, and a button whose handler returns the append plus a set-to-empty effect.",
    group: GUIDES_GROUP,
    task: "compose a form that submits",
    outcome:
      "typing a description and pressing the button appends exactly one item with that text and clears the entry",
    links: ["example.todo", "component.model", "state.paths"],
    kind: "how-to",
    content:
      "# How to compose a form that submits\n\nThe task: compose a form that submits — one named task, one verifiable outcome.\n\n## Shape of a form\n\nA form is two coordinated nodes: an input that edits a state path (component.model gives every prop a path), and a button whose pointer-down handler returns the submitted value as effect vectors. The whole form, with the packaged surface only:\n\n```ts\nimport {\n  initialTextareaExtra,\n  textarea,\n  textareaRefs,\n  type TextareaExtra,\n} from '@charly-vibes/tambor/components';\nimport { key, label, makeApp, root, verticalLayout, button, type Path } from '@charly-vibes/tambor/core';\n\ninterface FormState {\n  readonly text: string | null;\n  readonly todos: readonly string[];\n  readonly '::extra': TextareaExtra;\n}\n\nconst $text = key(root<FormState>(), 'text');\nconst $todos = key(root<FormState>(), 'todos');\nconst $extra = key(root<FormState>(), '::extra');\n\nconst app = makeApp<FormState>({\n  state: { text: null, todos: [], '::extra': initialTextareaExtra() },\n  refs: [textareaRefs],\n  view: (s) =>\n    verticalLayout([\n      textarea({\n        text: s.text,\n        textPath: $text,\n        extraPath: $extra,\n        focus: undefined,\n        state: s['::extra'],\n        font: null,\n      }),\n      button('Add', () => [\n        ['update', $todos, (todos: readonly string[]) => [...todos, s.text ?? '']],\n        ['set', $text, null],\n      ]),\n      label(s.todos.length === 0 ? 'nothing yet' : `added ${s.todos.length}`),\n    ]),\n});\n```\n\n## Bind the input\n\nThe textarea edits exactly the location its textPath names — typing writes $text and nothing else. Its editing state (cursor, selection) rides the ::extra map the extraPath names, seeded by initialTextareaExtra(). The textarea names its handlers as refs, so install them: makeApp({ refs: [textareaRefs] }).\n\n## Return the submit effects\n\nThe submit button returns two effects in one batch: the update appending the entry to $todos, then set $text back to null. Effects are plain data, applied in order, one repaint.\n\n## Verify the outcome\n\nIn the running app the verification is direct: type fourth, press Add, and the list gains exactly one item reading fourth while the entry reads empty again. The same outcome holds under any filter because every visible path reaches the original list (state.paths).",
  },
  {
    id: "how-to-drag-scroll",
    title: "How to wire drag-scrolling",
    statement:
      "Wire drag-scrolling so content larger than the viewport pans by wheel, touch and scrollbar drag without layout jumps.",
    description:
      "Scroll offsets live in the ephemeral interaction lane, never the persistent state, so 60 Hz pointer streams never enter history and never re-key the view cache.",
    group: GUIDES_GROUP,
    task: "wire drag-scrolling",
    outcome:
      "content pans via wheel, touch and scrollbar drag, with offsets clamped to the scrollable range and no layout jumps",
    links: ["app.toplevel", "components.scrollview", "interaction.lane"],
    kind: "how-to",
    content:
      "# How to wire drag-scrolling\n\nThe task: wire drag-scrolling — one named task, one verifiable outcome.\n\n## Place the scrollview\n\nWrap the content you want to pan in the scrollview component: it clips to the viewport and translates its body by the current scroll offset, keeping offsets within the scrollable range. The same component answers wheel, touch and scrollbar-drag input. Placing one takes a call and a render:\n\n```ts\nimport { call, render, scrollview } from '@charly-vibes/tambor/components';\nimport { label } from '@charly-vibes/tambor/core';\n\nconst pane = render(\n  call(scrollview, {\n    'scroll-bounds': [300, 900],\n    body: label('tall content'),\n  }),\n);\n```\n\n## Keep offsets in the lane\n\nThe offsets themselves live in the app's ephemeral interaction lane (interaction.lane) — the per-app store outside the persistent state. Drag deltas update the lane, never the state tree, so a pointer stream at 60 Hz never enters undo history and never changes the state identity the route-time view cache keys on.\n\n## Route from the top level\n\nThe app toplevel manages the drag gestures and clears focus on a click that hits nothing, so wiring drag-scrolling is: place the scrollview, give it lane-backed offset paths, and let the toplevel route the gestures. Scrollbar drags are refs, so install them: makeApp({ refs: [scrollbarRefs] }).\n\n## Verify the outcome\n\nIn the running app: content larger than the viewport pans by wheel, by touch drag, and by dragging the scrollbar; releasing at any point leaves the content settled inside the scrollable range with the layout around it unshifted — that is the no-layout-jump bar.",
  },
  {
    id: "how-to-keyboard-focus",
    title: "How to move keyboard focus across components",
    statement:
      "Move keyboard focus across the select, textareas and buttons of a screen so Tab advances focus and each component keeps its own Enter behavior.",
    description:
      "Focus flows through the render context: focused textareas translate key, pointer and clipboard events into editing effects, and the event router hit-tests input to the matching descendant.",
    group: GUIDES_GROUP,
    task: "move keyboard focus across components",
    outcome:
      "Tab advances focus through every focusable component in a stable order while each keeps its own Enter behavior",
    links: [
      "event.model",
      "components.select",
      "components.textarea",
      "ui.mobile",
    ],
    kind: "how-to",
    content:
      "# How to move keyboard focus across components\n\nThe task: move keyboard focus across components — one named task, one verifiable outcome.\n\n## Focus is passed, not global\n\nEach component receives focus through the render context. A focused textarea translates key, pointer and clipboard events into effects that edit its text, cursor and selection; the select opens and closes on keyboard interaction. Textarea and select handlers are refs: install them when the app is built —\n\n```ts\nimport {\n  selectEffects,\n  selectListRefs,\n  selectRefs,\n  textareaEffects,\n  textareaRefs,\n} from '@charly-vibes/tambor/components';\nimport { makeApp } from '@charly-vibes/tambor/core';\n\nconst app = makeApp({\n  state: {},\n  view: () => null,\n  effects: [selectEffects, textareaEffects()],\n  refs: [selectRefs, selectListRefs, textareaRefs],\n});\n```\n\n## The tab order\n\nBecause every focusable component declares its own hit area (event.model) and the textarea components keep a cursor, the traversal order is the visual, layout order of the screen: entry, select, textarea, submit. A focused component's Enter behavior is component-specific: inside the new-todo textarea it submits the form (the enter middleware replaces the insert-newline intent), inside a body textarea it inserts a newline, and on the select it confirms the choice.\n\n## The button caveat\n\nThe button paints a real, focusable <button> — visual focus lands on it like on any control — but keyboard click-activation (Enter or Space producing the button's effects) is NOT wired yet: the DOM adapter forwards pointer events, and the accessibility model that routes activation is tambor-2ep. Until that lands, a keyboard user presses Tab to focus but a pointer (or the app's own key handler) triggers the action.\n\n## Verify the outcome\n\nIn the running app, Tab lands on each control in a stable order and the focused control is visibly the active one; Enter performs that control's own action where the component translates it. On a touch device the hit areas enlarge to at least 44 by 44 (ui.mobile) while the drawn size stays unchanged.",
  },
  {
    id: "how-to-store-view",
    title: "How to store a view",
    statement:
      "Choose between a closure and a ref, then write a view to JSON and read it back so it still answers events.",
    description:
      "A ref is a function written as data. With refs, named canvas layers and by-key rows a view can be stored, sent and replayed.",
    group: GUIDES_GROUP,
    task: "store a view and use it later",
    outcome:
      "a view read back from JSON answers a click with the same effects as the view it was made from",
    links: ["event.model", "effect.dispatch", "state.paths", "components.canvas_layer"],
    kind: "how-to",
    snippets: ["portable-view"],
    content:
      "# How to store a view\n\nThe task: store a view and use it later — one named task, one verifiable outcome. The sample module apps/docs/samples/portable-view.ts holds every step below.\n\n## Closure or ref\n\nA closure is the simplest handler and keeps working everywhere. It is code, so it cannot be written to JSON. A ref is the same function written as data: a name plus the values the closure would have held, such as { ref: \"slider/slide\", with: { min: 0, max: 50 } }.\n\nUse a closure while the view is used where it was made. Use a ref when the view is stored, sent, compared or replayed. A handler that always answers the same effects needs neither: write the list, as in on(\"mouse-down\", [[\"delete\", $todo]], drawing).\n\ndefref(name, make) gives a name its meaning. make receives the captured values and returns the function. Install the map with makeApp({ refs: [myRefs] }); shipped components export theirs, such as textareaRefs, scrollbarRefs, selectRefs and selectListRefs. A duplicate name throws in makeApp; an unknown name throws when its event arrives. A stored view holds names, so renaming a ref breaks it.\n\nShipped components put no closure of their own in a view. A closure you pass to one as a prop is still a closure.\n\n## Check that the view is data\n\nmakeApp({ portable: true }) throws on a view that JSON would change, and names each place. closures(view) returns the same list for a test.\n\n## Store and load\n\nViews are plain data, so the round trip is two calls on the packaged surface:\n\n```ts\nimport { fromJson, label, toJson } from '@charly-vibes/tambor/core';\n\nconst view = label('Add Todo');\nconst text = toJson(view);\n// the host lends what is not data: a measure for labels and buttons\nconst measure = (text: string): readonly [number, number] => [text.length, 1];\nconst restored = fromJson(text, { measure });\n```\n\nThe host lends what is not data: measure for labels and buttons, refs (usually app.refs) so each ref can check its data, and allow, the only ref and effect names the view may use.\n\nWithout an allow list any ref and any effect passes, including a delete of any path: read such a view only from a trusted sender. An allow list limits the ref and effect names the view itself carries, including the effect lists it supplies. It does not limit paths or values, so an allowed delete or set can still address any part of the state, and what an allowed ref emits, and at which paths, is that ref's behaviour: its only guard is the check function you give defref to refuse bad data. Whatever the list says, fromJson refuses an image or canvas layer of more than maxPixels pixels (4096 * 4096 unless the host sets it).\n\nRoute an event through the received view with dispatch(view, event, \"strict\", app.refs), then pass the intents to app.dispatch.\n\n## Name canvas layers\n\nA canvas layer created without a name holds pixels and is not portable. Create it with a name, as in canvasLayer({ name, width, height, draw }), and call it with a data id. The node then holds only the name, the size and the id. The receiving side builds layerHost(layers, find), where find returns the data for an id, and passes it as the backend's layers option. Unchanged data is not drawn again.\n\n## Address rows by key\n\nA stored view may be older than the state. A position such as the second row can then point at another item. Give each row an id and address it with [\"by-key\", \"id\", todo.id], as the todo app does. An event for a removed row changes nothing: its whole batch is dropped and reported to makeApp({ onMissingRow }).\n\n## Verify the outcome\n\nrun() in the sample stores the todo view, loads it with an allow list and clicks Add Todo on the loaded view: the list gains one item reading fourth.\n\nThis stores one view, not a whole app: the view function that turns state into a view is still code.",
  },
  {
    id: "explanation-core-model",
    title: "Explanation: tambor's core model",
    statement:
      "What the core model is: UI as a pure function of state — views are plain values, handlers return effects, components edit parent state only through derived paths.",
    description:
      "The mental model behind every tambor page: one render function from state to view, one dispatch rule from event to state change, and where each guarantee comes from.",
    group: GUIDES_GROUP,
    prerequisites: [
      "strict TypeScript",
      "the counter tutorial fresh in mind",
    ],
    links: ["tambor", "component.model", "typing.model", "path.derivation"],
    kind: "explanation",
    content:
      "# Explanation: tambor's core model\n\nPrerequisites: strict TypeScript, and the counter tutorial fresh in mind. This page defines the concepts before using them.\n\n## Views are plain values\n\nA view is a plain, immutable node tree — layout combinators, labels, textareas, buttons — with computable origin and bounds. Rendering is a pure function of state, so the same definition runs on the canvas, DOM and text backends unchanged.\n\n## Handlers return effects\n\nEvents never mutate state directly. A handler is a pure function that returns effects — plain data vectors the dispatcher applies in order, then triggers exactly one repaint. You can read a handler's behavior off its return value.\n\n## Components edit through derived paths\n\nA component never holds a pointer into parent state. It binds names through destructuring and iteration (component.model), and the path deriver gives every name a path that selects and updates that exact location (path.derivation) — so a row under a filter still edits the matching original element.\n\n## Where each guarantee comes from\n\nThe typed core closes the holes: makeApp<S, E> types the state and the effect vocabulary, paths carry their focus type, and app.dispatch accepts only the app's declared effect union — an undeclared effect, or a value written through a path whose focus does not match, is a compile-time type error. A view like the tutorial's counter says all of it in types:\n\n```ts\nimport { key, label, makeApp, root, verticalLayout, type Path } from '@charly-vibes/tambor/core';\n\ninterface Todo {\n  readonly done: boolean;\n}\n\nconst $done = key(root<Todo>(), 'done');\n\nconst app = makeApp<Todo>({\n  state: { done: false },\n  effects: {\n    toggle: (_ctx, path: Path<Todo>) => [['update', path, (done: boolean) => !done]],\n  },\n  view: (s) => verticalLayout([label(s.done ? 'done' : 'not done')]),\n});\n\napp.dispatch(['toggle', $done]);\n```\n\nWhat is not compile-time checked is rejected by the profile: the default strict profile throws on an unknown effect type, an unknown node tag, or a path that addresses nothing — before any state change applies, so the batch rolls back whole; makeApp({ profile: \"membrane\" }) reports and skips instead, matching the corpus's membrane quirks.",
  },
  {
    id: "explanation-when-not-to-use",
    title: "Explanation: when not to use tambor",
    statement:
      "Where the model stops paying: DOM-focused features, imperative heavyweight needs, and consumers that want plain host data with no wrapper.",
    description:
      "An honest boundary: the view-as-data model earns its keep for state-driven, cross-backend UIs, and costs more than it returns for the cases here.",
    group: GUIDES_GROUP,
    prerequisites: [
      "a working knowledge of tambor's view and effect model (the core-model explanation)",
    ],
    links: ["tambor", "interop.model", "distribution.packaging"],
    kind: "explanation",
    content:
      "# Explanation: when not to use tambor\n\nPrerequisites: the core-model explanation. This page states the cases the view-as-data model does not serve well, so choosing tambor is a decision, not a default.\n\n## DOM-glued features\n\nView and effect semantics live in tambor's own node model and dispatcher. If your screen is mostly browser-natural behavior — arbitrary imperative effects on every paint, vendor widgets with their own event plumbing — you are paying the translation layer's tax for no cross-backend gain.\n\n## When state is not the story\n\nTambor is built around a pure state function. A UI whose behavior is dominated by imperative, external state — sockets, editor keystroke streams owned elsewhere — fights the model; the parts that do not derive from state become awkward effects.\n\n## Hosts that want plain data\n\nThe library accepts and returns host data directly, so a squint or ClojureScript program needs no wrapper beyond an optional five-function data-ops object (interop.model) — but if your consumer is a non-TypeScript host that wants nothing but JS values, the typed surface still rides the package. Even the event router is plain data in, intents out:\n\n```ts\nimport { dispatch, label } from '@charly-vibes/tambor';\n\nconst tree = label('hello');\nconst intents = dispatch(tree, { type: 'mouse-down', pos: [3, 3] });\n```\n\n## The decision\n\nUse tambor when the UI is a pure function of application state, needs to run on more than one backend, and benefits from the typed surface's compile-time checks on views, paths and effects. For anything dominated by the cases above, a platform-native approach solves it in less code.",
  },
];
