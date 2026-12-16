#!/bin/sh
# testaruda exec loop — extracted from lefthook.yml (tambor-j44) so the
# pre-push job can run it under tools/gate-timing.sh.
#
# exec loop: select → run → ingest → calibrate.
# Exit 0 = selected tests ran and passed; exit 20 = no tests affected
# (benign — nothing to run). Any other code blocks the push.
#
# `|| code=$?`: lefthook scripts may run under -e semantics like the CI
# mirror — a bare failing command would abort before the tolerance check
# runs (same latent bug fixed in ci.yml, tambor-kpx).
#
# Tolerated codes: 0 = ran and passed, 20 = nothing affected, 10 =
# store uncalibrated (first run after init/reset — calibration is
# non-blocking, tambor-cpd). An exit 10 must carry parseable
# calibration output: NOT CALIBRATED with 0 actual failures is the
# vacuous pass, NOT CALIBRATED with failures > 0 blocks, and exit 10
# without parseable calibration output blocks as unparseable instead
# of being tolerated (tambor-1eq).
#
# Calibration ruling (tambor-cpd, 2026-10-14): the gate is non-blocking
# for the vacuous case only. With 0 actual failures, recall@k is
# degenerate (0/0) — a clean run gives no ranking evidence either way,
# so NOT CALIBRATED there is a VACUOUS PASS and is said out loud, never
# silent. With actual failures > 0, a low-recall ranking normally
# co-occurs with genuinely failing tests (exec propagates the runner's
# nonzero exit before calibrate could matter); if NOT CALIBRATED ever
# shows with an otherwise-tolerated exit, it blocks. Unparseable
# calibration output fails loud. testaruda upstream (PR #85) makes the
# engine print the vacuous pass itself; this wrapper keeps the guarantee
# for the pre-release engine too.
#
# Retry (tambor-1eq): the store can flip uncalibrated between invocations
# (a CI ingest invalidates it; the next run re-calibrates), so a first
# exit 10 that is NOT the vacuous case (no "Actual failures: 0") is
# re-run ONCE — the first run's recalibration makes the second
# deterministic — and the second result decides. That path costs a
# second full exec loop (select → run → ingest → calibrate), accepted
# because a non-vacuous exit 10 is rare. The pipeline oracle
# (.wai/resources/oracles/tests-pass.sh) delegates here.

set -eu

code=0
tmp=$(mktemp /tmp/testaruda-exec.XXXXXX.log)
trap 'rm -f "$tmp"' EXIT INT TERM

run_exec() {
  if testaruda exec >"$tmp" 2>&1; then
    code=0
  else
    code=$?
  fi
  cat "$tmp"
}

run_exec
if [ "$code" -eq 10 ] && ! grep -q "Actual failures: 0" "$tmp"; then
  echo "testaruda: exit 10 without vacuous evidence — re-running once (store may have recalibrated, tambor-1eq)"
  run_exec
fi

if [ "$code" -eq 0 ] || [ "$code" -eq 20 ]; then
  if grep -q "NOT CALIBRATED" "$tmp"; then
    if grep -q "Actual failures: 0" "$tmp"; then
      echo "testaruda: calibration gate vacuous pass — 0 actual failures, recall@k degenerate 0/0 (nothing to rank; non-blocking per tambor-cpd)"
    else
      echo "testaruda: NOT CALIBRATED with actual failures > 0 or unparseable output — blocking per tambor-cpd" >&2
      exit 1
    fi
  fi
  exit 0
fi
if [ "$code" -eq 10 ]; then
  if grep -q "NOT CALIBRATED" "$tmp"; then
    if grep -q "Actual failures: 0" "$tmp"; then
      echo "testaruda: calibration gate vacuous pass — 0 actual failures, recall@k degenerate 0/0 (nothing to rank; non-blocking per tambor-cpd)"
      exit 0
    fi
    echo "testaruda: NOT CALIBRATED with actual failures > 0 — blocking per tambor-cpd" >&2
    exit 1
  fi
  echo "testaruda: exit 10 without parseable calibration output — blocking (unparseable)" >&2
  exit 1
fi
echo "testaruda exec failed with exit code $code" >&2
exit "$code"
