/**
 * Purpose: distribution.packaging — the components subpath barrel: the
 *   component set (hover, numeric, select, textarea, scrollview,
 *   virtual_list, pinned_panel, canvas_layer, memo, ring_buffer,
 *   worker_effect), the component model primitives
 *   (defineComponent/call/render) and the component effect maps.
 * Responsibilities: re-export every component an app composes — the
 *   components themselves, the wiring data they need (effect maps and
 *   ref maps) and the prop/option types they are called with — under the
 *   stable names of the components specs in openspec/specs.
 * Rationale: openspec/changes/consolidate-public-surface makes the
 *   component set reachable: none of it was exported before the
 *   ./components subpath existed, while the specs teach these components.
 *   The view vocabulary the components build on (label, button, layout)
 *   stays on ./core so one name per concept holds — this barrel exports
 *   the components, not the view constructors.
 */

/**
 * The component model: declarations, calls, rendering and the call-site
 * sizing helpers (component.model).
 */
export {
  call,
  defineComponent,
  render,
  setHeight,
  setWidth,
  stretchHeight,
  stretchWidth,
  type Body,
  type CallSite,
  type Component,
  type ComponentCall,
  type MapDecl,
  type ParamDecl,
  type PropDecl,
  type Props,
} from "../model/component.ts";

/**
 * hover: the basic interactive components — on-hover, on-mouse-out,
 * button, checkbox — with their toggle effect and enter/leave refs
 * (components.hover).
 */
export {
  button,
  checkbox,
  hoverEffects,
  hoverRefs,
  onHover,
  onMouseOut,
  type CheckboxProps,
  type HoverOptions,
} from "./hover/hover.ts";

/**
 * numeric: the counter and slider components and their inc/dec and
 * slide wiring (components.numeric).
 */
export { counter, numericEffects } from "./numeric/counter.ts";
export { slider, sliderRefs } from "./numeric/slider.ts";

/**
 * select: the dropdown and dropdown-list components, their open/close
 * and row-hover refs, the select effect and the option vocabulary
 * (components.select).
 */
export { dropdown, selectEffects, selectRefs } from "./select/dropdown.ts";
export { dropdownList, selectListRefs } from "./select/list.ts";
export { type Option, type Options } from "./select/types.ts";

/**
 * textarea: the multiline editor, its editing effect map, its shared
 * refs and the prop/option types a host fills (components.textarea).
 */
export {
  textarea,
  textareaRefs,
  type TextareaProps,
  type TextareaVariant,
} from "./textarea/textarea.ts";
export { textareaEffects } from "./textarea/effects.ts";
export {
  DEFAULT_TEXTAREA_PROFILE,
  initialTextareaExtra,
  type TextareaExtra,
  type TextareaIntentOptions,
  type TextareaProfile,
} from "./textarea/edit.ts";
export { fixedMetrics, type Metrics } from "./textarea/buffer.ts";

/**
 * scrollview: the scrolling container and the scrollbar refs an app
 * installs to route drags and wheels (components.scrollview).
 */
export { scrollbarRefs } from "./scrollview/scrollbar.ts";
export { scrollview } from "./scrollview/scrollview.ts";

/**
 * virtual_list: the windowed list component, its view and the pure
 * window geometry (components.virtual_list).
 */
export * from "./virtual_list/index.ts";

/**
 * pinned_panel: the scroll-offset-pinned panel component
 * (components.pinned_panel).
 */
export { pinnedPanel } from "./pinned_panel/index.ts";

/**
 * canvas_layer: the named-layer component over the DOM-free raster seam
 * (components.canvas_layer).
 */
export * from "./canvas_layer/index.ts";

/**
 * memo: the render memo and the state selector (component.model
 * render_cached).
 */
export {
  memo,
  createSelector,
  type Memoized,
  type Selected,
} from "./memo/memo.ts";

/**
 * ring_buffer: the bounded series the plots fold over (plain data in,
 * data out).
 */
export {
  appendSeries,
  boundedSeries,
  foldSeries,
  newestSeries,
  type BoundedSeries,
} from "./ring_buffer/ring_buffer.ts";

/**
 * worker_effect: the worker effect map, handler, client and envelope —
 * the off-thread effect seam.
 */
export {
  TERMINATED_MESSAGE,
  makeWorkerEffect,
  makeWorkerEffectRunner,
  type WorkerEffectClient,
} from "./worker_effect/client.ts";
export {
  runWorkerEffect,
  type WorkerEffectHandler,
  type WorkerEffectRequest,
  type WorkerEffectResponse,
} from "./worker_effect/envelope.ts";
export {
  workerEffectEffects,
  workerEffectHandler,
  type WorkerEffectErrorEffect,
  type WorkerEffectReplyEffect,
  type WorkerEffectSpawnEffect,
} from "./worker_effect/effect.ts";
