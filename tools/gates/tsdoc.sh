#!/bin/sh
# Requires TSDoc on every exported declaration in src/. The vendored gate
# first runs its own cases, so that a broken gate cannot pass.
set -eu
cd "$(dirname "$0")/../.."
bun tools/tsdoc/cases.ts "$PWD/tools/tsdoc/tsdoc-gate.ts" "$PWD/tools/tsdoc/fixtures"
bun tools/tsdoc/tsdoc-gate.ts --min 1 src
