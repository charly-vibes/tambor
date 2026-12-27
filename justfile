# tambor — dev commands
#
# Gates live in lefthook.yml (pre-push: version check, ah check --run-tests,
# pretender gate, testaruda exec, tsc, eslint, scaffold-debt report) — this
# justfile is the dev loop, not the gate. DDL test-runner standard (recorded in
# the dulce-de-leche repo): `just test` is the most obvious entry — the
# testaruda exec loop for the TDD red→green cycle; `just test-full` is the
# plain vitest suite (the same `npx vitest run` CI runs). Selection is for fast
# feedback, never a gate substitute.
#
# House standard: dulce-de-leche justfile structure; testaruda exit-code
# contract (0 = ran and passed, 10 = store uncalibrated, 20 = nothing
# affected — all green) per tools/gates/testaruda-exec.sh; exit-4 self-heal
# after wild-z56.

set shell := ["bash", "-uc"]

default:
    @just --list

# === Test Commands ===

# TDD loop (default for red→green): testaruda exec — select the tests the
# working diff affects, run only those, ingest results, calibrate. The gate
# script owns the tolerance contract (0/10/20 green, calibration veto per
# tambor-cpd). The local store (.testaruda/, gitignored) is initialized on
# first use; a stale store self-heals (wild-z56).
test:
    #!/usr/bin/env bash
    set -uo pipefail
    if [ ! -d .testaruda ]; then
      testaruda init || { echo "❌ testaruda init failed" >&2; exit 1; }
    fi
    code=0
    tools/gates/testaruda-exec.sh || code=$?
    case "$code" in
      0|10|20) exit 0 ;;
      4)
        echo "⚠️ runner exit 4 — pruning stale local calibration store and retrying once (wild-z56)" >&2
        rm -rf .testaruda
        testaruda init || { echo "❌ testaruda re-init failed" >&2; exit 1; }
        tools/gates/testaruda-exec.sh ;;
      *) exit "$code" ;;
    esac

# Full suite, no selection (plain vitest — slowest, complete signal).
# CI parity: .github/workflows/ci.yml runs this same command + testaruda exec.
test-full:
    npx vitest run

# Blast-radius preview: which tests a change WOULD affect — runs nothing.
# Useful before a refactor; optionally name files: just test-blast src/label.ts
test-blast *files:
    #!/usr/bin/env bash
    if [ -z "{{files}}" ]; then
      testaruda select --pre-edit --human
    else
      testaruda select --pre-edit --human --files "{{files}}"
    fi

# Selection-only run (executes the affected tests, still ingests) without
# the full exec loop's calibrate step — same runner the gate uses.
test-selected:
    testaruda select --safe --human

# Self-check of this justfile's test recipes (house standard: red→green)
test-justfile:
    tools/check-justfile.sh

# Browser lane (fixture interactions + recorded risks); name specs to narrow:
# just e2e gallery.spec.ts
e2e *files:
    npx playwright test --config tests/e2e/playwright.config.ts {{files}} --project=desktop --project=mobile-380 --reporter=line

# Real-shell look-and-feel audit (tambor-v3s): built demo-dist page, every
# demo, 320/380/800/1440, machine-readable report at test-results/visual-audit.json
e2e-visual:
    npx playwright test --config tests/e2e/playwright.config.ts visual-audit.spec.ts --project=desktop --reporter=line

# Bombadil exploration for one demo: `just bombadil counter`. Builds
# demo-dist, serves the fixture on BOMBADIL_PORT (default 4601) and runs
# the pinned CLI for BOMBADIL_TIME_LIMIT (default 60s); traces land in
# target/bombadil/<demo>/. Local exploration only — never a gate.
bombadil demo:
    tools/bombadil-run.sh {{demo}}

# === Health Commands ===

# Architecture guards: tarball allowlist, import layers, tool version pins
# (the layer and version scripts are the ones CI runs; CI reaches the pack
# probe through its contract test).
guards:
    tools/pack-probe.sh
    tools/layers-check.sh
    tools/check-versions.sh

# testaruda config/store validation (same check pre-commit runs)
testaruda-doctor:
    testaruda doctor

# Type-check (tsc strict — same command as the tsc-typecheck CI/pre-push gate, tambor-j5n)
type-check:
    npx tsc -p tsconfig.json --noEmit

# Lint (typescript-eslint, the three audit rules — tambor-ip9; same as CI/pre-push)
lint:
    npx eslint .
