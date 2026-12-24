#!/usr/bin/env bash
# Run ONLY after the browser timing lane is finished. All inputs are local code
# and public calendar/synthetic fixtures. No credentials, real market/holdout data.
set -euo pipefail
export GIT_NO_LAZY_FETCH=1 GIT_TERMINAL_PROMPT=0 GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=protocol.allow GIT_CONFIG_VALUE_0=never
repo="$(cd "$1" && pwd)"
tools="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "${2:?output directory}"
out="$(cd "$2" && pwd)"
src="$out/pinned-runtime"
cd "$repo"
mkdir -p "$src"
for arm in production phase1 phase2; do
 case "$arm" in
  production) ref=cfd94a894113f879f390e5ab47fd94e3e2fc0492;;
  phase1) ref=ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e;;
  phase2) ref=98d73c400ac5da4ca5106488bef8cc2ece130dfa;;
 esac
 mkdir -p "$src/$arm"
 git archive "$ref" assets/js/exchange-calendar.js analysis-worker-refactor.js v9-engine-refactor.js engine-src | tar -x -C "$src/$arm"
done
{
 printf 'Git head '; git rev-parse HEAD
 printf 'Verified pinned component SHA256\n'
 for p in "$src/production" "$src/phase1" "$src/phase2" "$repo"; do
  sha256sum "$p/v9-engine-refactor.js" "$p/analysis-worker-refactor.js" "$p/assets/js/exchange-calendar.js"
  diff -r "$src/production/engine-src" "$p/engine-src"
 done
 sha256sum assets/js/market-intelligence.js index.html release.json
} > "$out/final-source.txt"
node "$tools/phase3-calendar-cold.cjs" "$repo" --integrated > "$out/final-calendar-cold.json"
node "$tools/calendar-compute-bench.cjs" "$repo" > "$out/calendar-compute-bench.json"
for arm in phase1 phase2 phase3; do
 input="$src/$arm"; [ "$arm" != phase3 ] || input="$repo"
 node perf/engine-contract.cjs "$src/production" "$input" > "$out/engine-contract-$arm.json"
done
node perf/worker-parity.cjs "$src/production" > "$out/final-codex-worker.txt"
node perf/calendar.cjs "$src/production" > "$out/final-calendar.txt"
node perf/historical-reopen.cjs . > "$out/final-historical-reopen.json"
node engine-src/build.cjs --check > "$out/final-build.txt"
printf 'engine source generator and exact bundle checks PASS\n' >> "$out/final-build.txt"
node scripts/prepare-release.cjs --check > "$out/final-release.txt"
printf 'release fingerprint check PASS\n' >> "$out/final-release.txt"
node --test --test-reporter=tap tests/unit/*.js > "$out/final-unit.tap" 2>&1
tail -9 "$out/final-unit.tap"
