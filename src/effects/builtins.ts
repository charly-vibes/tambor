/**
 * Purpose: effect.dispatch — the builtin effects and the default state
 *   handler (split out of effects/dispatch.ts).
 * Responsibilities: apply update/set/get/delete and
 *   clipboard-copy/clipboard-cut; say which types are builtin; report
 *   through tap. The profile on the handler context decides the quirks:
 *   "membrane" reports and skips an unknown type and keeps silent path
 *   semantics, anything else (strict, the default) throws on both.
 * Rationale: openspec/specs/effect-dispatch/spec.md is the design
 *   authority. Its imports from dispatch.ts are types only — erased, so
 *   there is no runtime cycle.
 */

import { fnOf } from "../refs.ts";
import { DELETED, type Leaf } from "./paths-core.ts";
import { select, type Path } from "./paths.ts";
import { updateLeaf, writePath } from "./paths-walk.ts";
import type { Effect, HandlerContext } from "./dispatch.ts";

/** tap> — a skipped or ignored effect is reported. */
export function tap(value: unknown): void {
  console.log(value);
}

/** The types the dispatcher applies itself (the lane builtin included). */
export function isBuiltin(type: unknown): boolean {
  switch (type) {
    case "set":
    case "update":
    case "delete":
    case "get":
    case "lane":
    case "clipboard-copy":
    case "clipboard-cut":
      return true;
    default:
      return false;
  }
}

function write(state: unknown, path: Path, leaf: Leaf, ctx: HandlerContext, removing?: boolean): unknown {
  const strict = ctx.profile === "membrane" ? undefined : path;
  return writePath(state, path, leaf, { strict, removing, refs: ctx.refs });
}

function builtin(state: unknown, effect: Effect, ctx: HandlerContext): unknown {
  const [type, ...args] = effect;
  switch (type) {
    case "set":
      return write(state, args[0] as Path, () => args[1], ctx);
    case "update":
      return write(
        state,
        args[0] as Path,
        updateLeaf(fnOf(args[1], ctx.refs), args.slice(2)),
        ctx,
      );
    case "delete":
      return write(state, args[0] as Path, () => DELETED, ctx, true);
    case "get":
      /** get is a pure read: the value at path, state unchanged */
      select(state, args[0] as Path, ctx.refs);
      return state;
    case "clipboard-copy":
    case "clipboard-cut":
      /** writes the string to the system clipboard through the backend */
      ctx.backend?.copyToClipboard?.(args[0] as string);
      return state;

    default:
      if (ctx.profile !== "membrane") throw new Error(`unknown effect type: ${String(type)}`);
      tap(`unknown effect type: ${String(type)}`);
      return state;
  }
}

/** The default handler applies builtin effects against the state in order. */
export function defaultHandler(state: unknown, effects: readonly Effect[], ctx: HandlerContext): unknown {
  return effects.reduce<unknown>((out, effect) => builtin(out, effect, ctx), state);
}
