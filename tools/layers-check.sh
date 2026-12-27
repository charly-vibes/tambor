#!/usr/bin/env bash
# Purpose: import-layer gate of the add-architecture-guards change (I6).
# Responsibilities: cruise src/ against .dependency-cruiser.cjs and compare the
#   violating from->to edges with tools/layers-baseline.json, failing on a new
#   edge and on a baseline entry that no longer violates (shrink rule).
# Rationale: openspec/changes/add-architecture-guards is the design authority; a
#   ratchet that tolerates stale entries rots into a permanent ignore list.
set -euo pipefail
cd "$(dirname "$0")/.."

baseline=tools/layers-baseline.json
live=$(npx depcruise --config .dependency-cruiser.cjs --output-type json src |
  jq -c '[.summary.violations[] | {from, to}] | unique')

new=$(jq -r --argjson live "$live" '($live - .)[] | "  \(.from) -> \(.to)"' "$baseline")
stale=$(jq -r --argjson live "$live" '(. - $live)[] | "  \(.from) -> \(.to)"' "$baseline")

if [[ -n $new ]]; then
  printf 'layers-check: new layer violations (see .dependency-cruiser.cjs):\n%s\n' "$new" >&2
fi
if [[ -n $stale ]]; then
  printf 'layers-check: fixed violations, delete these entries from %s:\n%s\n' "$baseline" "$stale" >&2
fi
[[ -z $new && -z $stale ]] || exit 1
echo "layers-check: PASS"
