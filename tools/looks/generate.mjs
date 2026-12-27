// Purpose: print a checked look as a typed TypeScript lookup.
// Responsibilities: one interface for the state axes, one for the slots
//   (each slot typed as the tokens it can take), a table whose key type
//   lists every state, and the lookup function.
// Rationale: openspec/changes/add-component-looks/design.md D2. The output
//   depends only on the resolved table, so equal looks print identical
//   bytes and the committed file can be compared exactly. Token names
//   only: the component resolves colors, so no theme import appears here.

import { cellName } from "./core.mjs";

const quote = (s) => JSON.stringify(s);
const pascal = (s) => s[0].toUpperCase() + s.slice(1);

// The header comment of the generated file.
const header = (component, sourceName) => `// Purpose: the ${component} look — the color token of each slot in each state.
// Responsibilities: ${component}Look returns token names for a state; the key
//   type lists every state, so a missing row is a type error.
// Rationale: GENERATED from ${sourceName}.law and ${sourceName}.look by
//   tools/looks — do not edit; run \`node tools/looks/cli.mjs write\`.`;

/** An exported interface of readonly [field, type] pairs. */
const interfaceOf = (name, fields) => `export interface ${name} {
${fields.map(([field, fieldType]) => `  readonly ${field}: ${fieldType};`).join("\n")}
}`;

export function generateLook(law, table, sourceName) {
  const axes = [...law.axes];
  const type = pascal(law.component);
  const tokenOf = (slot, context) => table.get(cellName(slot, context)).token;
  const axisType = (values) => (typeof values[0] === "boolean" ? "boolean" : values.map(quote).join(" | "));
  const slotType = (slot) => [...new Set(law.contexts.map((c) => tokenOf(slot, c)))].sort().map(quote).join(" | ");
  const keyOf = (context) => axes.map(([axis]) => `${axis}=${context[axis]}`).join(" ");
  const keyTemplate = axes.map(([axis]) => `${axis}=\${${type}State[${quote(axis)}]}`).join(" ");
  const keyExpression = axes.map(([axis]) => `${axis}=\${state.${axis}}`).join(" ");
  return `${header(law.component, sourceName)}

${interfaceOf(`${type}State`, axes.map(([axis, values]) => [axis, axisType(values)]))}

${interfaceOf(`${type}Look`, law.slots.map((slot) => [slot, slotType(slot)]))}

type ${type}Key = \`${keyTemplate}\`;

const TABLE: Readonly<Record<${type}Key, ${type}Look>> = {
${law.contexts.map((c) => `  ${quote(keyOf(c))}: { ${law.slots.map((s) => `${s}: ${quote(tokenOf(s, c))}`).join(", ")} },`).join("\n")}
};

export function ${law.component}Look(state: ${type}State): ${type}Look {
  return TABLE[\`${keyExpression}\`];
}
`;
}
