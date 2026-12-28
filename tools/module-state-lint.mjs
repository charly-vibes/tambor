// Purpose: the module-state lint gate (move-app-state-into-app §5) —
//   the no-restricted-syntax selectors for module-level mutable state and
//   the eslint processor that applies the committed carve-out list.
// Responsibilities: flag top-level let/var and top-level
//   new Map|Set|WeakMap as errors; exempt exactly the sites listed in
//   module-state-baseline.json ("file:line:kind"), each of which carries
//   a rationale comment in the source; fail on entries whose site is gone.
// Rationale: an exemption is per site and must go stale loudly, which
//   inline disable comments do not give per kind; a processor does that inside
//   `npx eslint .`, the command CI and lefthook already run.

import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const BASELINE = "tools/module-state-baseline.json";

/** `declare` bindings are ambient types, not state. */
const TOP_LEVEL = ":matches(Program, Program > ExportNamedDeclaration) > VariableDeclaration[declare!=true]";

const KINDS = {
  "module-let": {
    selector: `${TOP_LEVEL}[kind=/^(let|var)$/]`,
    message: "Module-level mutable binding: keep state in the App, not in the module.",
  },
  "module-collection": {
    selector: `${TOP_LEVEL} NewExpression[callee.name=/^(Map|Set|WeakMap)$/]:not(:function NewExpression)`,
    message: "Module-level Map/Set/WeakMap: keep state in the App, not in the module.",
  },
};

/** Options for no-restricted-syntax, one entry per baseline kind. */
export const moduleStateSelectors = Object.values(KINDS);

const KIND_BY_MESSAGE = new Map(Object.entries(KINDS).map(([kind, { message }]) => [message, kind]));

/**
 * A deleted file is never linted, so its entries cannot be reported per
 * file: fail while loading the config instead.
 */
function loadBaseline() {
  const entries = JSON.parse(readFileSync(join(ROOT, BASELINE), "utf8"));
  const gone = entries.filter((entry) => !existsSync(join(ROOT, entry.split(":")[0])));
  if (gone.length > 0) {
    throw new Error(`Stale entries in ${BASELINE} (file is gone), delete them: ${gone.join(", ")}`);
  }
  return entries;
}

const baseline = loadBaseline();

function staleMessage(entry) {
  return {
    ruleId: "no-restricted-syntax",
    severity: 2,
    message: `Stale module-state baseline entry "${entry}": no such site, delete it from ${BASELINE}.`,
    line: Number(entry.split(":")[1]),
    column: 1,
  };
}

function applyCarveOuts(messages, filename) {
  const file = relative(ROOT, filename).split(sep).join("/");
  const unseen = new Set(baseline.filter((entry) => entry.startsWith(`${file}:`)));
  const kept = messages.filter((message) => {
    const kind = KIND_BY_MESSAGE.get(message.message);
    return !kind || !unseen.delete(`${file}:${message.line}:${kind}`);
  });
  return [...kept, ...[...unseen].map(staleMessage)];
}

export const moduleStateProcessor = {
  meta: { name: "tambor/module-state", version: "1.0.0" },
  preprocess: (text) => [text],
  postprocess: (messageLists, filename) => applyCarveOuts(messageLists.flat(), filename),
  supportsAutofix: true,
};
