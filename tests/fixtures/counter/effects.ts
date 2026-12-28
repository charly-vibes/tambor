// Purpose: the example.counter app views with their effect handlers
//   wired — the tracer example on top of the T3 state paths and effect
//   dispatch.
// Responsibilities: counter(num, $num) lays out the "more!" button
//   beside the decimal label, and the button's pointer-down handler
//   returns exactly one effect, counter-increment with the num path
//   (more_emits_increment); counterCounter(nums, $nums) stacks the Add
//   Counter button above one counter per entry of nums, in order, where
//   each counter's num path is nums plus seq-nth(i)
//   (independent_counters), and the Add Counter button returns
//   add-counter with the nums path (add_appends_zero). counterEffects
//   holds both effects (counter_effects).
// Rationale: openspec/specs/example-counter/spec.md is the design authority. The
//   layout-only reference implementation lives in tests/fixtures/counter/views.ts
//   (T1); this module adds only the handler wiring the effect contracts
//   need. Handlers are pure: they capture their arguments at render
//   time (args_captured_at_render) and return effects as plain data —
//   application is the dispatcher's job.

import { label as decimalString } from "../../../src/label.ts";
import { horizontalLayout, verticalLayout } from "../../../src/views/layout.ts";
import { button, label as labelNode, type Elem, type Handler } from "../../../src/views/model.ts";
import type { Ref } from "../../../src/effects/ref.ts";
import type { Path } from "../../../src/effects/paths.ts";
import type { Effect, EffectMap } from "../../../src/effects/dispatch.ts";

export const counterEffects: EffectMap = {
  /** counter-increment adds 1 to the number at the path. */
  "counter-increment": (dispatch, ...raw: unknown[]) => {
    const path = raw[0] as Path;
    dispatch(["update", path, (n: unknown) => (n as number) + 1]);
  },
  /** add-counter appends 0 to the list at the path. */
  "add-counter": (dispatch, ...raw: unknown[]) => {
    const path = raw[0] as Path;
    dispatch(["update", path, (nums: unknown) => [...(nums as unknown[]), 0]]);
  },
};

// A "more!" button beside label(num), in that order (counter_layout);
// pressing it returns exactly one effect, counter-increment with the
// num path (more_emits_increment).
export function counter(num: number, $num?: Ref<number>): readonly Elem[] {
  const numRef = $num;
  const onClick: Handler | undefined = numRef
    ? (): Effect[] => [["counter-increment", numRef.path]]
    : undefined;
  return horizontalLayout([button("more!", onClick), labelNode(decimalString(num))])!;
}

// An "Add Counter" button on top of one counter per entry of nums, in
// order (stack_layout). A counter at index i has the path nums then
// seq-nth(i) (independent_counters); pressing Add Counter returns
// add-counter with the nums path (add_appends_zero).
export function counterCounter(nums: readonly number[], $nums?: Ref<readonly number[]>): readonly Elem[] | null {
  const entryRefs = $nums?.each() as readonly Ref<number>[] | undefined;
  const rows = nums.map((n, i) => counter(n, entryRefs?.[i]));
  const numsRef = $nums;
  const onAdd: Handler | undefined = numsRef
    ? (): Effect[] => [["add-counter", numsRef.path]]
    : undefined;
  return verticalLayout([button("Add Counter", onAdd), ...rows]);
}