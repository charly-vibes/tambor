// Purpose: executable contract tests for the testaruda-exec gate wrapper
//   (tools/gates/testaruda-exec.sh, tambor-1eq).
// Responsibilities: pin the tolerance contract at the wrapper boundary —
//   exit 0 and exit 20 pass without a retry, a vacuous exit 10 passes
//   without a retry, a non-vacuous exit 10 retries once and then either
//   passes (recalibrated into the vacuous pass) or blocks when still
//   unparseable, NOT CALIBRATED with failures blocks, and any other
//   non-zero code propagates without a retry.
// Rationale: the wrapper owns the 0/10/20 tolerance (tambor-cpd) and the
//   pipeline oracle (.wai/resources/oracles/tests-pass.sh) delegates
//   here, so these tests pin the single source of truth. A shim
//   `testaruda` on PATH stands in for the real engine, configurable per
//   invocation via env.

import { expect, it, describe, afterEach } from "vitest";
// @ts-expect-error node:child_process has no type declarations here
import { spawnSync } from "node:child_process";
// @ts-expect-error node:fs has no type declarations here
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
// @ts-expect-error node:os has no type declarations here
import { tmpdir } from "node:os";
// @ts-expect-error node:path has no type declarations here
import path from "node:path";

const wrapper = path.resolve("tools/gates/testaruda-exec.sh");

const tmpdirs: string[] = [];
function tmpDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "testaruda-exec-"));
  tmpdirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tmpdirs.splice(0)) rmSync(dir, { recursive: true });
});

function shimEnv(dir: string, code: number, out: string, code2?: number, out2?: string): Record<string, string> {
  const bin = path.join(dir, "bin");
  mkdirSync(bin);
  const shim = path.join(bin, "testaruda");
  writeFileSync(
    shim,
    [
      "#!/bin/sh",
      'n=$(cat "$COUNT_FILE" 2>/dev/null || echo 0)',
      "n=$((n + 1))",
      'echo "$n" > "$COUNT_FILE"',
      'if [ -n "$SHIM_OUT2" ] && [ "$n" -ge 2 ]; then',
      '  printf \'%s\\n\' "$SHIM_OUT2"',
      '  exit "${SHIM_CODE2:-$SHIM_CODE}"',
      "fi",
      'printf \'%s\\n\' "$SHIM_OUT"',
      'exit "$SHIM_CODE"',
      "",
    ].join("\n"),
  );
  chmodSync(shim, 0o755);
  // no process.env: the strict-typing gate runs tsc over tests/ without
  // node types, and the shim only needs cat/printf from the default dirs
  return {
    PATH: `${bin}:/usr/bin:/bin`,
    SHIM_CODE: String(code),
    SHIM_OUT: out,
    ...(code2 !== undefined ? { SHIM_CODE2: String(code2) } : {}),
    ...(out2 !== undefined ? { SHIM_OUT2: out2 } : {}),
    COUNT_FILE: path.join(dir, "count"),
  };
}

function run(env: Record<string, string>): ReturnType<typeof spawnSync> {
  return spawnSync(wrapper, [], { env, encoding: "utf8" });
}

function calls(env: Record<string, string>): number {
  return Number(readFileSync(env["COUNT_FILE"], "utf8").trim());
}

describe("testaruda-exec.sh tolerance", () => {
  it("exit 0 passes without a retry", () => {
    const env = shimEnv(tmpDir(), 0, "all green");
    const r = run(env);
    expect(r.status).toBe(0);
    expect(calls(env)).toBe(1);
  });

  it("exit 20 passes without a retry (nothing affected)", () => {
    const env = shimEnv(tmpDir(), 20, "no tests affected");
    const r = run(env);
    expect(r.status).toBe(0);
    expect(calls(env)).toBe(1);
  });

  it("a vacuous exit 10 passes without a retry", () => {
    const env = shimEnv(tmpDir(), 10, "NOT CALIBRATED\nActual failures: 0");
    const r = run(env);
    expect(r.status).toBe(0);
    expect(calls(env)).toBe(1);
    expect(r.stdout).toContain("vacuous pass");
  });

  it("a non-vacuous exit 10 that recalibrates into a vacuous pass passes", () => {
    const env = shimEnv(tmpDir(), 10, "uncalibrated garbage", 10, "NOT CALIBRATED\nActual failures: 0");
    const r = run(env);
    expect(r.status).toBe(0);
    expect(calls(env)).toBe(2);
    expect(r.stdout).toContain("re-running once");
  });

  it("a non-vacuous exit 10 that stays unparseable retries once then blocks", () => {
    const env = shimEnv(tmpDir(), 10, "garbage output");
    const r = run(env);
    expect(r.status).toBe(1);
    expect(calls(env)).toBe(2);
    expect(r.stdout).toContain("re-running once");
    expect(r.stderr).toContain("unparseable");
  });

  it("NOT CALIBRATED with failures blocks", () => {
    const env = shimEnv(tmpDir(), 10, "NOT CALIBRATED\nActual failures: 2");
    const r = run(env);
    expect(r.status).toBe(1);
    expect(calls(env)).toBe(2);
    expect(r.stderr).toContain("blocking");
  });

  it("any other non-zero code propagates without a retry", () => {
    const env = shimEnv(tmpDir(), 5, "boom");
    const r = run(env);
    expect(r.status).toBe(5);
    expect(calls(env)).toBe(1);
    expect(r.stderr).toContain("exit code 5");
  });
});
