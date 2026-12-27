#!/usr/bin/env node
// Purpose: the looks gate — run from the repo root (Node 22.18+, which
//   loads src/ui/theme.ts directly).
// Responsibilities:
//   check             every src/**/*.law has a valid look and an up-to-date
//                     generated file; every look and generated file has a law
//   write             the same, but refresh the generated files
//   gate --base REF   compare the looks with REF; every changed cell must be
//                     covered by a scope file that this branch adds or edits
// Rationale: openspec/changes/add-component-looks/design.md. src/ui/theme.ts
//   stays the only palette source. Exit 0 = accepted, 1 = rejected, 2 = usage.
//
// A scope file is openspec/changes/<id>/looks.scope, one permission a line:
//   src/components/select/row: bg @ hover     these cells may change
//   src/components/select/row: law            the law may be added or changed

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { checkLook, contains, diffTables, parseLaw, parseLook, parseRegion, resolveLook } from "./core.mjs";
import { generateLook } from "./generate.mjs";

const read = (path) => readFileSync(path, "utf8");
const generatedPath = (stem) => join(dirname(stem), `${basename(stem)}-look_generated.ts`);

async function loadPalette() {
  const { TOKENS, SCHEMES, tokenValue } = await import(pathToFileURL(resolve("src/ui/theme.ts")).href);
  const palette = Object.fromEntries(
    SCHEMES.map((scheme) => [scheme, Object.fromEntries(TOKENS.map((t) => [t, tokenValue(t, scheme)]))]),
  );
  return { tokens: TOKENS, palette };
}

// Paths without their suffix ("src/components/select/row"), from any of
// the three files, so an orphan of any kind is noticed.
function findStems() {
  const stems = new Set();
  for (const path of readdirSync("src", { recursive: true })) {
    const m = /^(.*?)(?:\.law|\.look|-look_generated\.ts)$/.exec(path);
    if (m !== null) stems.add(join("src", m[1]).replaceAll("\\", "/"));
  }
  return [...stems].sort();
}

function build(stem, theme) {
  for (const ext of ["law", "look"])
    if (!existsSync(`${stem}.${ext}`)) return { errors: [`MISSING    ${stem}.${ext}`] };
  try {
    const law = parseLaw(read(`${stem}.law`));
    const { table, errors } = checkLook(law, read(`${stem}.look`), theme.tokens, theme.palette);
    if (errors.length > 0) return { errors };
    return { errors, law, table, text: generateLook(law, table, basename(stem)) };
  } catch (e) {
    if (!(e instanceof SyntaxError)) throw e;
    return { errors: [`INVALID    ${e.message}`] };
  }
}

const labelled = (stem, errors) => errors.map((e) => `${stem}: ${e}`);

function checkAll(theme, write) {
  const errors = [];
  for (const stem of findStems()) {
    const built = build(stem, theme);
    errors.push(...labelled(stem, built.errors));
    if (built.errors.length > 0) continue;
    const path = generatedPath(stem);
    const fresh = existsSync(path) && read(path) === built.text;
    if (fresh) continue;
    if (write) {
      writeFileSync(path, built.text);
      console.log(`WROTE      ${path}`);
    } else errors.push(`${stem}: STALE      ${path} — run node tools/looks/cli.mjs write`);
  }
  return errors;
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

function gitFiles(base) {
  const names = new Set(git("ls-tree", "-r", "--name-only", base).split("\n"));
  return (path) => (names.has(path) ? git("show", `${base}:${path}`) : undefined);
}

// Permissions this branch grants: scope files that differ from the base.
// Old scope files already on the base branch authorize nothing.
function readScopes(atBase) {
  const scopes = [];
  const root = "openspec/changes";
  for (const change of existsSync(root) ? readdirSync(root).sort() : []) {
    const path = `${root}/${change}/looks.scope`;
    if (!existsSync(path) || atBase(path) === read(path)) continue;
    for (const line of read(path).split("\n").map((l) => l.replace(/(^|\s)\/\/.*$/, "").trim()).filter(Boolean)) {
      const m = /^([\w./-]+):\s*(\w+)\s*(?:@\s*(.*))?$/.exec(line);
      if (m === null) throw new SyntaxError(`${path}: bad line "${line}"`);
      scopes.push({ stem: m[1], slot: m[2], region: m[3] ?? "" });
    }
  }
  return scopes;
}

function covers(law, scope, change) {
  if (scope.slot !== change.slot) return false;
  if (!law.slots.includes(scope.slot)) throw new SyntaxError(`scope: unknown slot "${scope.slot}"`);
  return contains(parseRegion(law, scope.region, "scope"), change.context);
}

function gateStem(stem, atBase, scopes) {
  const mine = scopes.filter((s) => s.stem === stem);
  const [oldLaw, oldLook] = ["law", "look"].map((ext) => atBase(`${stem}.${ext}`));
  const removed = !existsSync(`${stem}.law`);
  const lawChanged = removed || oldLaw !== read(`${stem}.law`);
  if (lawChanged)
    return mine.some((s) => s.slot === "law") ? [] : [`${stem}: LAW        ${stem}.law changed without a "law" scope`];
  const law = parseLaw(oldLaw);
  // the base look may name a token this branch renamed, so any name parses
  const anyToken = { includes: () => true };
  const tableOf = (src) => resolveLook(law, parseLook(law, src, anyToken)).table;
  const changes = diffTables(tableOf(oldLook ?? ""), tableOf(read(`${stem}.look`)));
  for (const c of changes) console.log(`CHANGE     ${stem}: ${c.cell}: ${c.from} -> ${c.to}`);
  return changes
    .filter((c) => !mine.some((s) => covers(law, s, c)))
    .map((c) => `${stem}: SCOPE      ${c.cell} changed without a scope`);
}

function gateAll(theme, base) {
  const errors = checkAll(theme, false);
  if (errors.length > 0) return errors;
  const atBase = gitFiles(base);
  const scopes = readScopes(atBase);
  const before = git("ls-tree", "-r", "--name-only", base, "src").split("\n");
  const removed = before.filter((p) => p.endsWith(".law")).map((p) => p.slice(0, -4));
  return [...new Set([...findStems(), ...removed])].flatMap((stem) => gateStem(stem, atBase, scopes));
}

async function main([command, flag, base]) {
  const known = { check: () => flag === undefined, write: () => flag === undefined, gate: () => flag === "--base" && base !== undefined };
  if (!Object.hasOwn(known, command ?? "") || !known[command]()) {
    console.error("usage: node tools/looks/cli.mjs check | write | gate --base <git ref>");
    return 2;
  }
  const theme = await loadPalette();
  const errors = command === "gate" ? gateAll(theme, base) : checkAll(theme, command === "write");
  for (const e of errors) console.error(e);
  console.log(errors.length > 0 ? `looks: REJECTED (${errors.length})` : "looks: ACCEPTED");
  return errors.length > 0 ? 1 : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (e) {
  if (!(e instanceof SyntaxError)) throw e;
  console.error(`INVALID    ${e.message}`);
  process.exitCode = 1;
}
