// Purpose: the row look — the color token of each slot in each state.
// Responsibilities: rowLook returns token names for a state; the key
//   type lists every state, so a missing row is a type error.
// Rationale: GENERATED from row.law and row.look by
//   tools/looks — do not edit; run `node tools/looks/cli.mjs write`.

export interface RowState {
  readonly selected: boolean;
  readonly hover: boolean;
}

export interface RowLook {
  readonly bg: "accent" | "background" | "hover";
  readonly fg: "foreground" | "on-accent";
}

type RowKey = `selected=${RowState["selected"]} hover=${RowState["hover"]}`;

const TABLE: Readonly<Record<RowKey, RowLook>> = {
  "selected=false hover=false": { bg: "background", fg: "foreground" },
  "selected=false hover=true": { bg: "hover", fg: "foreground" },
  "selected=true hover=false": { bg: "accent", fg: "on-accent" },
  "selected=true hover=true": { bg: "accent", fg: "on-accent" },
};

export function rowLook(state: RowState): RowLook {
  return TABLE[`selected=${state.selected} hover=${state.hover}`];
}
