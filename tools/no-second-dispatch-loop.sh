#!/usr/bin/env bash
# Purpose: distribution.packaging "One dispatch implementation" gate —
#   the former interop dispatch loop (interDispatch) must not exist as
#   code and must not be imported anywhere (consolidate-public-surface §3).
# Responsibilities: search src/ for the identifier outside comments and
#   fail naming file and line when a definition or import remains.
# Rationale: openspec/changes/consolidate-public-surface is the design
#   authority: makeOpsApp rides the core makeApp dispatcher, so a second
#   loop would fork the commit stream the runtime-invalidation spec pins.
set -euo pipefail
cd "$(dirname "$0")/.."

HITS="$(grep -rn 'interDispatch' src --include='*.ts' | grep -Ev ':[0-9]+:\s*(//|\*|/\*)' || true)"
if [ -n "$HITS" ]; then
  echo "FAIL: the interop dispatch implementation still exists:" >&2
  echo "$HITS" >&2
  exit 1
fi
echo "no-second-dispatch-loop: PASS"
