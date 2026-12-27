// Purpose: the module-state lint ratchet (add-architecture-guards §4) —
//   the no-restricted-syntax selectors for module-level mutable state and
//   the eslint processor that applies the committed baseline.
// Responsibilities: flag top-level let/var and top-level
//   new Map|Set|WeakMap; downgrade sites listed in
//   module-state-baseline.json ("file:line:kind") to warnings; keep
//   unlisted sites as errors; fail on entries whose site is gone, so the
//   baseline only shrinks.
// Rationale: eslint has one severity per rule, so a per-site downgrade has
//   to happen on the reported messages; a processor does that inside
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

function applyBaseline(messages, filename) {
  const file = relative(ROOT, filename).split(sep).join("/");
  const unseen = new Set(baseline.filter((entry) => entry.startsWith(`${file}:`)));
  const graded = messages.map((message) => {
    const kind = KIND_BY_MESSAGE.get(message.message);
    if (!kind || !unseen.delete(`${file}:${message.line}:${kind}`)) return message;
    return { ...message, severity: 1, message: `${message.message} (baselined)` };
  });
  return [...graded, ...[...unseen].map(staleMessage)];
}

export const moduleStateProcessor = {
  meta: { name: "tambor/module-state", version: "1.0.0" },
  preprocess: (text) => [text],
  postprocess: (messageLists, filename) => applyBaseline(messageLists.flat(), filename),
  supportsAutofix: true,
};
