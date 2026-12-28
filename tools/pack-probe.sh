#!/usr/bin/env bash
# Purpose: distribution.packaging gate — pack, allowlist diff, clean-install
#   and ESM-import probe for the publishable tambor package (brief
#   tambor-y9d.1, tambor-ap6).
# Responsibilities: build nothing itself beyond npm's prepack hook, which
#   runs on a private copy of the working tree so its emit cannot race the
#   vitest workers reading and writing the shared dist/; pack the
#   tarball into a temp dir, fail on any file outside or missing from
#   tools/pack-allowlist.txt, install it into a pristine project, and assert
#   the clean-project import contract: root entry yields >=5 named exports
#   and the DOM-free ./core subpath resolves.
# Rationale: openspec/changes/add-distribution-packaging and
#   add-architecture-guards are the design authority; a clean-room install is
#   the only honest check that the exports map, files allowlist and emitted
#   declarations survive npm.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MIN_EXPORTS="${MIN_EXPORTS:-5}"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "== working tree copy =="
# exactly what npm pack and the prepack emit need: the manifest, the build
# configs, the sources and the docs npm auto-includes — a whole-tree copy
# races the concurrent gates writing .vitest/ during a push
mkdir -p "$WORK/repo/src"
cp "$REPO_ROOT/package.json" "$REPO_ROOT/tsconfig.json" \
   "$REPO_ROOT/tsconfig.build.json" "$WORK/repo/"
if [ -f "$REPO_ROOT/package-lock.json" ]; then
  cp "$REPO_ROOT/package-lock.json" "$WORK/repo/"
fi
for f in README.md CHANGELOG.md LICENSE; do
  if [ -f "$REPO_ROOT/$f" ]; then cp "$REPO_ROOT/$f" "$WORK/repo/"; fi
done
cp -R "$REPO_ROOT/src/." "$WORK/repo/src/"
ln -s "$REPO_ROOT/node_modules" "$WORK/repo/node_modules"

echo "== npm pack =="
TARBALL="$(cd "$WORK/repo" && npm pack --silent --pack-destination "$WORK" | tail -n1)"
TARBALL_PATH="$WORK/$TARBALL"
echo "packed: $TARBALL_PATH"

echo "== tarball allowlist =="
tar -tzf "$TARBALL_PATH" | sed 's|^package/||' | LC_ALL=C sort >"$WORK/packed.txt"
grep -v '^#' "$REPO_ROOT/tools/pack-allowlist.txt" | LC_ALL=C sort >"$WORK/allowed.txt"
EXTRA="$(LC_ALL=C comm -23 "$WORK/packed.txt" "$WORK/allowed.txt")"
MISSING="$(LC_ALL=C comm -13 "$WORK/packed.txt" "$WORK/allowed.txt")"
if [ -n "$EXTRA" ]; then
  echo "FAIL: packed but not in tools/pack-allowlist.txt (stale build output in dist/?):" >&2
  echo "$EXTRA" >&2
fi
if [ -n "$MISSING" ]; then
  echo "FAIL: in tools/pack-allowlist.txt but not packed (remove the stale entry):" >&2
  echo "$MISSING" >&2
fi
[ -z "$EXTRA$MISSING" ] || exit 1

echo "== clean project install =="
mkdir "$WORK/project"
cd "$WORK/project"
npm init -y >/dev/null
npm i --no-save --silent "$TARBALL_PATH" >/dev/null

echo "== ESM import probe =="
node -e '
  const min = Number(process.env.MIN_EXPORTS);
  Promise.all([import("@charly-vibes/tambor"), import("@charly-vibes/tambor/core")]).then(
    ([root, core]) => {
      const n = Object.keys(root).length;
      const c = Object.keys(core).length;
      console.log("exports:", n, "core:", c);
      if (n < min) {
        console.error(`FAIL: root @charly-vibes/tambor has ${n} named exports, need >= ${min}`);
        process.exit(1);
      }
      if (c < 1) {
        console.error("FAIL: @charly-vibes/tambor/core resolved but exports nothing");
        process.exit(1);
      }
    },
    (err) => {
      console.error("FAIL: clean-project import threw:", err.message);
      process.exit(1);
    }
  );
'
echo "PASS: clean-project ESM import ($MIN_EXPORTS+ named exports, ./core resolves)"
