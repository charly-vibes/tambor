#!/usr/bin/env bash
# Purpose: stamp generated facts into docs so hand-written numbers cannot drift
#   (tambor-cie.5, DRIFT-001/002/003, ACC-004).
# Responsibilities: compute specodelic pin (versions.ddl.toml), spec count
#   (openspec/specs), contract count (.espectacular/*/*.toml) and the
#   per-entry consumer bundle sizes (esbuild over the emitted dist/), then
#   rewrite the stamped regions of README.md and EVALUATION.md in place.
# Rationale: the review found README saying specodelic 0.4.0 while CI pins
#   0.7.0, EVALUATION saying 22 specs vs README's 24, a hand-written "329+"
#   contract count and a stale bundle size. Every copy is now generated; CI
#   regenerates and git-diffs to enforce accuracy (docs-accuracy gate).
#   consolidate-public-surface 4.3: the demo-PWA total was a demo artifact,
#   not a library fact — the README now stamps what a CONSUMER ships,
#   per entry.
set -euo pipefail
cd "$(dirname "$0")/.."

SPK_VERSION=$(sed -n 's/^specodelic = "\([^"]*\)".*/\1/p' versions.ddl.toml)
SPEC_COUNT=$(ls -1 openspec/specs | wc -l | tr -d ' ')
CONTRACT_COUNT=$(ls -1 .espectacular/*/*.toml | wc -l | tr -d ' ')

# Per-entry consumer sizes (consolidate-public-surface 4.3, ACC-004: never
# hand-stamp): the README quotes what a CONSUMER ships — the tutorial's
# counter on ./core, and the same app through the ./spa mount — measured
# from the emitted package with esbuild (minified ESM, tree-shaken). A
# fresh tsc emit feeds the fixtures; demo-dist is a demo concern and is
# NOT built here.
npx tsc -p tsconfig.build.json
SIZES=$(node tools/consumer-size.mjs)
fmt() { # fmt <bytes> <gzBytes> — "14.0 kB (4.9 kB gz)"
  node -e '
    const [raw, gz] = process.argv.slice(1).map(Number);
    process.stdout.write(`${(raw / 1024).toFixed(1)} kB (${(gz / 1024).toFixed(1)} kB gz)`);
  ' "$1" "$2"
}
CORE_SIZE=$(fmt "$(node -e 'console.log(JSON.parse(process.argv[1]).core)' "$SIZES")" \
  "$(node -e 'console.log(JSON.parse(process.argv[1]).coreGz)' "$SIZES")")
MOUNT_SIZE=$(fmt "$(node -e 'console.log(JSON.parse(process.argv[1]).mount)' "$SIZES")" \
  "$(node -e 'console.log(JSON.parse(process.argv[1]).mountGz)' "$SIZES")")

stamp() { # stamp <file> <marker> <value> — replace text between markers
  local file=$1 marker=$2 value=$3
  python3 - "$file" "$marker" "$value" <<'EOF'
import re, sys
path, marker, value = sys.argv[1], sys.argv[2], sys.argv[3]
text = open(path).read()
pattern = re.compile(
    r"(<!-- stamp:" + re.escape(marker) + r" -->).*?(<!-- /stamp:" + re.escape(marker) + r" -->)",
    re.DOTALL,
)
new, n = pattern.subn(lambda m: m.group(1) + value + m.group(2), text)
if n != 1:
    sys.exit(f"stamp error: marker {marker!r} in {path}: {n} matches (want 1)")
open(path, "w").write(new)
EOF
}

stamp README.md   spk-version    "$SPK_VERSION"
stamp README.md   spec-count     "$SPEC_COUNT"
stamp README.md   contract-count "$CONTRACT_COUNT contracts"
stamp README.md   core-size      "$CORE_SIZE"
stamp README.md   mount-size     "$MOUNT_SIZE"
stamp EVALUATION.md spec-count   "$SPEC_COUNT specs"

echo "stamped: spk=$SPK_VERSION specs=$SPEC_COUNT contracts=$CONTRACT_COUNT core=$CORE_SIZE mount=$MOUNT_SIZE"
