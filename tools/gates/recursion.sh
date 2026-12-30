#!/bin/sh
# Runs the vendored recursion audit on src/ with an empty list of approvals.
# It then plants one recursive function in a copy and requires the audit to
# refuse it.
#
# Blind spot: the audit sees cycles among functions of one module. Review
# looks for a cycle through two modules or through a function passed around.
set -eu
cd "$(dirname "$0")/../.."
repo=$(pwd -P)
# mktemp has its own line, so that a failure stops the script.
made=$(mktemp -d "${TMPDIR:-/tmp}/snoot-recursion.XXXXXX")
trap 'rm -rf "${made:?}"' EXIT
work=$(cd "$made" && pwd -P)
printf '%s\n' '{"schemaVersion":1,"boundedRecursions":[]}' > "$work/approved.json"

audit() {
  (cd "$1" && bun tools/lint/bundle/recursion.audit.js \
    --root . --source-root src --approvals "$work/approved.json" \
    --min-files 1 --expect-file src/domain/fence-mode.ts)
}

planted="$work/planted"
mkdir -p "$planted/tools/lint"
cp -R src eslint.config.js eslint.layers.json tsconfig.json package.json "$planted/"
cp -R tools/gates "$planted/tools/"
cp -R tools/lint/bundle tools/lint/package.json "$planted/tools/lint/"
ln -s "$repo/node_modules" "$planted/node_modules"
ln -s "$repo/tools/lint/node_modules" "$planted/tools/lint/node_modules"
cat >> "$planted/src/domain/fence-mode.ts" <<'TS'

/** Planted by tools/gates/recursion.sh. */
export const planted = (n: number): number => (n === 0 ? 0 : planted(n - 1))
TS

if ! audit "$repo" > "$work/report" 2>&1; then
  echo "recursion: FAIL"
  cat "$work/report"
  exit 1
fi
status=0
audit "$planted" > "$work/planted.report" 2>&1 || status=$?
if [ "$status" -ne 1 ] || ! grep -q '"category":"unapproved-scc"' "$work/planted.report"; then
  echo "recursion: FAIL: the planted recursion was not refused (exit $status)"
  tail -c 2000 "$work/planted.report"
  exit 1
fi
echo "recursion: OK (none in src, and the planted one is refused)"
