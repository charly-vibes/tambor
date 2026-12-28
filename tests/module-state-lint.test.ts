// Purpose: the module-state lint gate (distribution.packaging,
//   "Module-level mutable state is forbidden").
// Responsibilities: an unlisted site is an error, a listed carve-out is
//   silent, and a carve-out entry whose site is gone is an error.
// Rationale: openspec/changes/move-app-state-into-app tasks §5; runs the
//   repo's own eslint config over source text, so nothing is written.

// @ts-expect-error node builtin
import { readFileSync } from "node:fs";
import { ESLint } from "eslint";
import { expect, it } from "vitest";

const CARVE_OUT = "src/events/group-index.ts";
const eslint = new ESLint();

/** The module-state findings for `text` linted as the file `filePath`. */
async function findings(filePath: string, text: string): Promise<[number, string][]> {
  const [result] = await eslint.lintText(text, { filePath });
  return result!.messages
    .filter((m) => m.ruleId === "no-restricted-syntax")
    .map((m) => [m.severity, m.message]);
}

const source = (path: string): string => readFileSync(path, "utf8");

it("a new module-level Map in a library file is an error", async () => {
  const probe = `${source("src/label.ts")}\nexport const probe = new Map();\n`;
  expect(await findings("src/label.ts", probe)).toEqual([[2, expect.stringContaining("Module-level")]]);
}, 30_000);

it("a listed carve-out reports nothing, not even a warning", async () => {
  expect(await findings(CARVE_OUT, source(CARVE_OUT))).toEqual([]);
}, 30_000);

it("a carve-out entry whose site is gone is an error", async () => {
  const cleared = source(CARVE_OUT).replace("new WeakMap<object, GroupIndex>()", "undefined");
  expect(await findings(CARVE_OUT, cleared)).toEqual([[2, expect.stringContaining("Stale")]]);
}, 30_000);
