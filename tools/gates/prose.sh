#!/bin/sh
# Runs the prose linter over Snoot's Markdown and fails on a blocking finding.
# Vendored copies are left out, because their own repository checks them.
# Passing this gate is not a prose review. The linter finds only fixed phrases.
set -eu
cd "$(dirname "$0")/../.."
lint="python3 .claude/skills/humanized-prose-review/scripts/tell_lint.py"

made=$(mktemp -d "${TMPDIR:-/tmp}/snoot-prose.XXXXXX")
trap 'rm -rf "${made:?}"' EXIT
echo "This is not just a tool, it's a testament to seamless innovation." > "$made/bad.md"
echo "Snoot checks the examples in a comment." > "$made/good.md"
if $lint "$made/bad.md" > /dev/null 2>&1; then
  echo "prose: FAIL: the linter passed a planted bad sentence" >&2
  exit 2
fi
$lint "$made/good.md" > /dev/null || {
  echo "prose: FAIL: the linter refused a plain sentence" >&2
  exit 2
}

git ls-files -z --cached --others --exclude-standard -- '*.md' \
  ':!.claude/skills/**' ':!tools/lint/**' ':!tools/tsdoc/**' > "$made/files"
[ -s "$made/files" ] || {
  echo "prose: FAIL: no Markdown files found" >&2
  exit 2
}
xargs -0 -n 1 $lint < "$made/files"
echo "prose: OK"
