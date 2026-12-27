#!/usr/bin/env bash
# Purpose: CI/local parity gate of the add-architecture-guards change — the
#   installed gate tools match the pins in versions.ddl.toml.
# Responsibilities: compare every [tools] pin with the binary's --version
#   (`git:<rev>` pins: with cargo's install record, the adapters print no
#   version) and fail naming each skewed tool with both versions.
# Rationale: openspec/changes/add-architecture-guards (design D5) is the design
#   authority; an unverified pin file drifts, and then a local green run stops
#   predicting a CI green run.
set -euo pipefail
cd "$(dirname "$0")/.."

pins=versions.ddl.toml
crates="${CARGO_HOME:-$HOME/.cargo}/.crates.toml"

binary_of() {
  case "$1" in
    espectacular) echo ah ;;
    specodelic) echo spk ;;
    *) echo "$1" ;;
  esac
}

installed_version() {
  local found
  found=$("$1" --version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -n1) || true
  echo "${found:-unknown}"
}

installed_rev() {
  local source
  source=$(sed -n "s/^\"[^\"]*(\(.*\))\" = \[\"$1\"\]$/\1/p" "$crates" 2>/dev/null) || true
  case "$source" in
    git+*'#'*) echo "git:${source##*#}" ;;
    *) echo "${source:-unknown}" ;;
  esac
}

matches() {
  case "$2" in
    git:*) [[ $1 == "$2"* ]] ;;
    *) [[ $1 == "$2" ]] ;;
  esac
}

actual_for() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "not installed"
  elif [[ $2 == git:* ]]; then
    installed_rev "$1"
  else
    installed_version "$1"
  fi
}

count=0
skewed=0
while read -r tool pin; do
  count=$((count + 1))
  actual=$(actual_for "$(binary_of "$tool")" "$pin")
  if ! matches "$actual" "$pin"; then
    echo "check-versions: $tool: installed $actual, pinned $pin" >&2
    skewed=$((skewed + 1))
  fi
done < <(sed -n '/^\[tools\]/,$s/^\([A-Za-z0-9_-]*\) *= *"\([^"]*\)".*/\1 \2/p' "$pins")

if ((count == 0)); then
  echo "check-versions: FAIL: no pins read from $pins" >&2
  exit 1
fi
if ((skewed > 0)); then
  echo "check-versions: FAIL: $skewed of $count tools differ from $pins" >&2
  exit 1
fi
echo "check-versions: PASS ($count tools match $pins)"
