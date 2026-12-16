#!/usr/bin/env bash
# Purpose: Test oracle for the tdd-ro5 pipeline (green / refactor / fix-review / ship-close gates).
# Responsibilities: run testaruda's exec loop (select → run → ingest → calibrate)
#   against the changed surface and fail the gate if selected tests fail.
#   Accepts an artifact path as $1 (oracle contract) but inspects the repo.
# Exit 0 = pass, non-zero = fail; failure reason is written to stderr.
# Rationale: the tolerance contract (tambor-cpd: exit 0 / 20 nothing-affected /
# 10 vacuous-uncalibrated are green, uncalibrated read is retried once, anything
# else blocks) lives ONLY in tools/gates/testaruda-exec.sh. This oracle delegates
# to that wrapper so the pipeline gates and the git hooks can never disagree
# (tambor-1eq).
set -uo pipefail

# Artifact path ($1) accepted per the oracle contract but unused: this oracle
# inspects repository state at gate time rather than artifact contents.

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
# Wrapper stdout is diagnostic output; route it to stderr, keeping stdout clean.
exec sh "$root/tools/gates/testaruda-exec.sh" >&2
