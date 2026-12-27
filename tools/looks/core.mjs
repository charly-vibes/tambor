// Purpose: the looks language — which color token a component slot uses in
//   which state, resolved to a finite table that can be checked.
// Responsibilities: parse a law (axes, slots, requirements — owned by
//   people) and a look (rules — editable by agents); resolve every cell
//   (slot x state) to one token; report undefined or ambiguous cells and
//   broken requirements; diff two tables.
// Rationale: openspec/changes/add-component-looks/design.md. The most
//   specific region wins and there is no tie-break: two rules that
//   disagree where neither is more specific are an error, so rule order
//   never matters. Pure functions, no I/O.

const words = (s) => s.split(/\s+/).filter(Boolean);

function* statements(src) {
  for (const [i, raw] of src.split("\n").entries()) {
    const text = raw.replace(/(^|\s)\/\/.*$/, "").trim();
    if (text !== "") yield { text, n: i + 1 };
  }
}

function fail(n, message) {
  throw new SyntaxError(`line ${n}: ${message}`);
}

const NAME = /^[a-z][a-zA-Z0-9]*$/;

const LAW_STATEMENTS = {
  component(law, [name], n) {
    if (!NAME.test(name ?? "")) fail(n, "component needs a camelCase name");
    law.component = name;
  },
  flag(law, [name], n) {
    declareAxis(law, name, [false, true], n);
  },
  axis(law, [name, ...rest], n) {
    const values = rest.filter((w) => w !== "|");
    if (values.length < 2) fail(n, `axis "${name}" needs at least two values`);
    if (new Set(values).size < values.length) fail(n, `axis "${name}" repeats a value`);
    declareAxis(law, name, values, n);
  },
  slot(law, [name], n) {
    if (!NAME.test(name ?? "")) fail(n, "slot needs a camelCase name");
    if (law.slots.includes(name)) fail(n, `slot "${name}" declared twice`);
    law.slots.push(name);
  },
  require(law, [kind, fg, bg, min], n) {
    if (kind !== "contrast") fail(n, `unknown requirement "${kind}"`);
    if (!(Number(min) > 0)) fail(n, "contrast needs a minimum ratio");
    law.requires.push({ fg, bg, min: Number(min), n });
  },
};

function declareAxis(law, name, values, n) {
  if (!NAME.test(name ?? "")) fail(n, "an axis needs a camelCase name");
  if (law.axes.has(name)) fail(n, `axis "${name}" declared twice`);
  law.axes.set(name, values);
}

export function parseLaw(src) {
  const law = { component: "", axes: new Map(), slots: [], requires: [] };
  for (const { text, n } of statements(src)) {
    const [keyword, ...args] = words(text);
    if (!Object.hasOwn(LAW_STATEMENTS, keyword)) fail(n, `unknown statement "${keyword}"`);
    LAW_STATEMENTS[keyword](law, args, n);
  }
  if (law.component === "") throw new SyntaxError("the law names no component");
  for (const { fg, bg, n } of law.requires)
    for (const slot of [fg, bg])
      if (!law.slots.includes(slot)) fail(n, `unknown slot "${slot}"`);
  let contexts = [{}];
  for (const [axis, values] of law.axes)
    contexts = contexts.flatMap((c) => values.map((v) => ({ ...c, [axis]: v })));
  return { ...law, contexts };
}

// A region maps constrained axes to one value; axes it omits are free.
export function parseRegion(law, src, n) {
  const region = new Map();
  for (const word of words(src)) {
    const [, not, axis, value] = /^(!?)(\w+)(?:=([\w-]+))?$/.exec(word) ?? fail(n, `bad condition "${word}"`);
    const values = law.axes.get(axis) ?? fail(n, `unknown axis "${axis}"`);
    const wanted = value ?? not === "";
    if (!values.includes(wanted) || (value !== undefined && not !== "")) fail(n, `bad condition "${word}"`);
    if (region.has(axis)) fail(n, `axis "${axis}" is constrained twice`);
    region.set(axis, wanted);
  }
  return region;
}

export const contains = (region, context) => [...region].every(([axis, v]) => context[axis] === v);

/** a is strictly inside b: it keeps every constraint of b and adds some. */
const moreSpecific = (a, b) => a.size > b.size && [...b].every(([axis, v]) => a.get(axis) === v);

export function parseLook(law, src, tokens) {
  return [...statements(src)].map(({ text, n }) => {
    const [, slot, region = "", token] =
      /^(\w+)\s*(?:@\s*(.*?))?\s+=\s+([\w-]+)$/.exec(text) ?? fail(n, `expected "slot [@ region] = token", got "${text}"`);
    if (!law.slots.includes(slot)) fail(n, `unknown slot "${slot}"`);
    if (!tokens.includes(token)) fail(n, `unknown token "${token}"`);
    return { slot, region: parseRegion(law, region, n), token, n };
  });
}

export function describeContext(context) {
  const parts = Object.entries(context).map(([axis, v]) =>
    typeof v === "boolean" ? `${v ? "" : "!"}${axis}` : `${axis}=${v}`,
  );
  return parts.length > 0 ? ` @ ${parts.join(" ")}` : "";
}

export const cellName = (slot, context) => `${slot}${describeContext(context)}`;

function resolveCell(rules, slot, context) {
  const hits = rules.filter((r) => r.slot === slot && contains(r.region, context));
  const winners = hits.filter((r) => !hits.some((q) => moreSpecific(q.region, r.region)));
  const tokens = [...new Set(winners.map((r) => r.token))];
  if (tokens.length === 1) return { token: tokens[0] };
  const cell = cellName(slot, context);
  if (tokens.length === 0) return { error: `UNDEFINED  ${cell}` };
  return { error: `AMBIGUOUS  ${cell}: ${winners.map((r) => `${r.token} (line ${r.n})`).join(" vs ")}` };
}

// The whole look: cell name -> { slot, context, token }.
export function resolveLook(law, rules) {
  const table = new Map();
  const errors = [];
  for (const context of law.contexts)
    for (const slot of law.slots) {
      const { token, error } = resolveCell(rules, slot, context);
      if (error === undefined) table.set(cellName(slot, context), { slot, context, token });
      else errors.push(error);
    }
  return { table, errors };
}

const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

// WCAG contrast of two opaque 0..1 colors.
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// palette: { scheme: { token: color } }
export function brokenRequirements(law, table, palette) {
  const errors = [];
  for (const { fg, bg, min } of law.requires)
    for (const context of law.contexts)
      for (const [scheme, colors] of Object.entries(palette)) {
        const [f, b] = [fg, bg].map((slot) => table.get(cellName(slot, context)).token);
        const ratio = contrast(colors[f], colors[b]);
        if (ratio < min)
          errors.push(`CONTRAST   ${ratio.toFixed(2)} < ${min} in ${scheme}: ${f} on ${b} (${fg}/${bg}${describeContext(context)})`);
      }
  return errors;
}

export function checkLook(law, lookSrc, tokens, palette) {
  const { table, errors } = resolveLook(law, parseLook(law, lookSrc, tokens));
  return { table, errors: errors.length > 0 ? errors : brokenRequirements(law, table, palette) };
}

export function diffTables(before, after) {
  const changes = [];
  for (const cell of new Set([...before.keys(), ...after.keys()])) {
    const [from, to] = [before.get(cell), after.get(cell)];
    if (from?.token !== to?.token)
      changes.push({ cell, ...(to ?? from), from: from?.token ?? "(none)", to: to?.token ?? "(none)" });
  }
  return changes;
}
