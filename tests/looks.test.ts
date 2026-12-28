// Purpose: tests for the looks tool and its first user, the select row
//   (add-component-looks).
// Responsibilities: (1) the language: rule order never matters, a missing
//   overlap and a low-contrast pair are rejected; (2) the gate, run as the
//   real command in a scratch git repo: in-scope changes pass, others are
//   rejected, old scope files authorize nothing; (3) the repo's own looks
//   pass; (4) the drawn hovered and selected rows are readable in both
//   schemes.
// Rationale: openspec/changes/add-component-looks/design.md. The gate is
//   exercised through its command line because CI trusts its exit code.

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
// @ts-expect-error node builtin (tsconfig types exclude node)
import { execFileSync, spawnSync } from "node:child_process";
// @ts-expect-error node builtin (tsconfig types exclude node)
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
// @ts-expect-error node builtin (tsconfig types exclude node)
import { tmpdir } from "node:os";
// @ts-expect-error node builtin (tsconfig types exclude node)
import { join, resolve } from "node:path";

// @ts-expect-error plain JS build tool, no declarations
import * as looks from "../tools/looks/core.mjs";
import { rowLook } from "../src/components/select/row-look_generated.ts";
import { clearRenderCache } from "../src/model/component-cache.ts";
import { resolveAmbientTheme } from "../src/render/ambient-theme.ts";
import { SCHEMES, TOKENS, tokenValue, type Scheme } from "../src/ui/theme.ts";
import { hoverKey } from "../src/components/select/hover.ts";
import { collect, isLabel, isRect, isTranslate, isWithColor, listView } from "./helpers/select-view.ts";

const ROW = "src/components/select/row";
const CLI = resolve("tools/looks/cli.mjs");
const lawText: string = readFileSync(`${ROW}.law`, "utf8");
const lookText: string = readFileSync(`${ROW}.look`, "utf8");
const law = looks.parseLaw(lawText);
const palette = Object.fromEntries(
  SCHEMES.map((s) => [s, Object.fromEntries(TOKENS.map((t) => [t, tokenValue(t, s)]))]),
);
const errorsOf = (look: string, colors: unknown = palette): string[] =>
  looks.checkLook(law, look, TOKENS, colors).errors;

describe("looks language", () => {
  it("rule order never changes the result", () => {
    const rules = lookText.split("\n").filter((l) => / = /.test(l));
    const cells = (src: string): string[] =>
      [...looks.checkLook(law, src, TOKENS, palette).table].map(([k, c]) => `${k}: ${c.token}`);
    fc.assert(
      fc.property(fc.shuffledSubarray(rules, { minLength: rules.length }), (shuffled) => {
        expect(cells(shuffled.join("\n"))).toEqual(cells(lookText));
      }),
    );
  });

  it("two rules that disagree with neither more specific are an error", () => {
    const errors = errorsOf(lookText.replace("bg @ selected hover = accent\n", ""));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^AMBIGUOUS {2}bg @ selected hover: hover .* vs accent/);
  });

  it("a slot with no rule in some state is an error", () => {
    expect(errorsOf(lookText.replace("fg = foreground", "fg @ hover = foreground"))[0]).toMatch(/^UNDEFINED/);
  });

  it("the old light hover fill is rejected in the dark scheme", () => {
    const old = { ...palette, dark: { ...palette["dark"], hover: tokenValue("hover", "light") } };
    expect(errorsOf(lookText, old)).toEqual([
      "CONTRAST   1.06 < 4.5 in dark: foreground on hover (fg/bg @ !selected hover)",
    ]);
  });
});

describe("select row look", () => {
  afterEach(() => {
    resolveAmbientTheme(() => null);
    clearRenderCache();
  });

  // Each drawn row's label, fill and ink: an unwrapped label inherits the
  // shell's foreground.
  const drawnRows = (scheme: Scheme) => {
    resolveAmbientTheme(() => ({ matches: scheme === "dark" }));
    clearRenderCache();
    return collect(listView("that", { [hoverKey("this")]: true }), isTranslate).map((row) => {
      const colored = collect(row, isWithColor);
      return {
        text: collect(row, isLabel)[0]!.text,
        fill: colored.find((w) => collect(w, isRect).length > 0)?.color,
        ink: colored.find((w) => collect(w, isLabel).length > 0)?.color ?? tokenValue("foreground", scheme),
      };
    });
  };

  it("hovered and selected row labels meet 4.5:1 in light and dark", () => {
    for (const scheme of SCHEMES) {
      const filled = drawnRows(scheme).filter((r) => r.fill !== undefined);
      expect(filled.map((r) => r.text), scheme).toEqual(["This", "That"]);
      for (const { text, fill, ink } of filled)
        expect(looks.contrast(ink, fill), `${text} in ${scheme}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("a selected row looks the same hovered or not", () => {
    expect(rowLook({ selected: true, hover: true })).toEqual(rowLook({ selected: true, hover: false }));
  });
});

describe("looks gate", () => {
  let repo = "";
  const git = (...args: string[]): void => {
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: repo, stdio: "pipe" });
  };
  const put = (path: string, text: string): void => {
    mkdirSync(join(repo, path, ".."), { recursive: true });
    writeFileSync(join(repo, path), text);
  };
  const run = (...args: string[]): { status: number; out: string } => {
    const r = spawnSync("node", [CLI, ...args], { cwd: repo, encoding: "utf8" });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };
  /** Edit the look, refresh the generated file, and gate against main. */
  const gateLook = (look: string): { status: number; out: string } => {
    put(`${ROW}.look`, look);
    run("write");
    return run("gate", "--base", "main");
  };
  const mutedHover = lookText.replace("bg @ hover = hover", "bg @ hover = background");
  const scopeFile = "openspec/changes/x/looks.scope";

  beforeAll(() => {
    repo = mkdtempSync(join(tmpdir(), "looks-"));
    for (const f of [`${ROW}.law`, `${ROW}.look`, `${ROW}-look_generated.ts`, "src/ui/theme.ts"])
      cpSync(resolve(f), join(repo, f), { recursive: true });
    put("package.json", '{"type":"module"}');
    execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
    git("add", "-A");
    git("commit", "-qm", "base");
  });
  afterEach(() => {
    git("reset", "-q", "--hard", "main");
    git("clean", "-fdq");
  });
  afterAll(() => rmSync(repo, { recursive: true, force: true }));

  it("an untouched tree passes and an unscoped change is rejected", () => {
    expect(run("gate", "--base", "main").status).toBe(0);
    const { status, out } = gateLook(mutedHover);
    expect(status).toBe(1);
    expect(out).toContain("SCOPE      bg @ !selected hover changed without a scope");
  });

  it("a scope admits its own cells and no others", () => {
    put(scopeFile, `${ROW}: bg @ hover\n`);
    expect(gateLook(mutedHover).status).toBe(0);
    expect(gateLook(lookText.replaceAll("= accent", "= foreground")).status).toBe(1);
  });

  it("a scope file already on the base branch authorizes nothing", () => {
    put(scopeFile, `${ROW}: bg @ hover\n`);
    git("add", "-A");
    git("commit", "-qm", "old scope");
    try {
      expect(gateLook(mutedHover).status).toBe(1);
    } finally {
      git("reset", "-q", "--hard", "HEAD~1");
    }
  });

  it("a law change needs its own scope line", () => {
    put(`${ROW}.law`, lawText.replace("4.5", "1"));
    expect(run("gate", "--base", "main").out).toContain('changed without a "law" scope');
    put(scopeFile, `${ROW}: law\n`);
    expect(run("gate", "--base", "main").status).toBe(0);
  });

  it("a hand-edited generated file is stale", () => {
    put(`${ROW}-look_generated.ts`, "// edited\n");
    const { status, out } = run("check");
    expect(status).toBe(1);
    expect(out).toContain("STALE");
  });

  it("a deleted law cannot leave its look behind", () => {
    rmSync(join(repo, `${ROW}.law`));
    expect(run("gate", "--base", "main").out).toContain(`MISSING    ${ROW}.law`);
  });
});

it("every look in this repo passes the check", () => {
  expect(spawnSync("node", [CLI, "check"], { encoding: "utf8" }).status).toBe(0);
});
