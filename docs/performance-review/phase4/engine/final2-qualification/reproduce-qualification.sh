#!/usr/bin/env bash
# Usage reproduce-qualification.sh FINAL_REPO OUT MAIN P1 P2 P3
# Each input is a complete local checkout of the stated revision; no downloads,
# provider data, account login or holdout access. Git protocols disabled.
set -euo pipefail
REPO=$(realpath "$1"); OUT="$(mkdir -p "$2" && realpath "$2")"
MAIN=$(realpath "$3"); P1=$(realpath "$4"); P2=$(realpath "$5"); P3=$(realpath "$6")
export GIT_NO_LAZY_FETCH=1 GIT_TERMINAL_PROMPT=0 GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=protocol.allow GIT_CONFIG_VALUE_0=never
cd "$REPO"
test "$(git rev-parse HEAD)" = c67ec2482f5706aff3fa8b27672b555b71e9fc62
test "$(git rev-parse HEAD^{tree})" = d860647a484810578775a331517e483fa15da0da
test -z "$(git status --porcelain)"
test "$(git -C "$MAIN" rev-parse HEAD)" = cfd94a894113f879f390e5ab47fd94e3e2fc0492
test "$(git -C "$P1" rev-parse HEAD)" = ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e
test "$(git -C "$P2" rev-parse HEAD)" = 98d73c400ac5da4ca5106488bef8cc2ece130dfa
test "$(git -C "$P3" rev-parse HEAD)" = 9e1e30430e9832a326c74c6ed5cbf5dec9fa9325
{
 echo "HEAD $(git rev-parse HEAD)"
 echo "TREE $(git rev-parse HEAD^{tree})"
 for p in "$MAIN" "$P1" "$P2" "$P3"; do git -C "$p" rev-parse HEAD HEAD^{tree}; done
 for p in "$MAIN" "$P1" "$P2" "$P3" "$REPO"; do
   sha256sum "$p/v9-engine-refactor.js" "$p/analysis-worker-refactor.js" "$p/assets/js/exchange-calendar.js"
   diff -r "$MAIN/engine-src" "$p/engine-src"
 done
 cmp "$P3/assets/js/exchange-calendar.js" assets/js/exchange-calendar.js
 cmp "$P3/analysis-worker-refactor.js" analysis-worker-refactor.js
 echo 'FROZEN ENGINE SOURCES, FINAL WORKER AND CALENDAR MATCH'
 git diff --exit-code 9e1e304 HEAD -- assets/sec research19 integrations engine-src v9-engine-refactor.js validation-status docs/performance-review/phase3 docs/performance-review/phase2
 echo 'ALL PHASE 3 PROTECTED ARCHIVE TREES BYTE-IDENTICAL'
 printf 'SEC HISTORY MEMBER COUNT '; git ls-tree -r HEAD assets/sec/history | wc -l
 printf 'SEC PIN MEMBER COUNT '; git ls-tree -r HEAD assets/sec/pins | wc -l
 printf 'SEC TREE '; git rev-parse HEAD:assets/sec
 for item in assets/sec/history research19 integrations/fundamental engine-src; do
   a=$(git rev-parse "cfd94a8:$item"); b=$(git rev-parse "HEAD:$item")
   test "$a" = "$b"; printf 'MAIN/FINAL TREE EXACT %s %s\n' "$item" "$a"
 done
} > "$OUT/protected-archives.txt"
for arm in p1 p2 p3 p4; do
 case $arm in p1) p="$P1";; p2) p="$P2";; p3) p="$P3";; p4) p="$REPO";; esac
 node perf/engine-contract.cjs "$MAIN" "$p" > "$OUT/engine-contract-$arm.json"
done
node perf/worker-parity.cjs "$MAIN" > "$OUT/codex-worker.txt"
node perf/phase3-calendar-cold.cjs . --integrated > "$OUT/calendar-integrated.json"
# Execute only the complete deterministic parity prefix; the original script's
# following loop is timing instrumentation, which is deliberately excluded here.
node - "$MAIN" > "$OUT/calendar-exhaustive.txt" <<'NODE'
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');const f=path.resolve('perf/calendar.cjs');const source=fs.readFileSync(f,'utf8');const marker="const t=Date.parse('2026-12-14T15:00Z');";
assert.equal(source.split(marker).length,2,'exact parity harness boundary');
vm.runInNewContext(source.split(marker)[0],{require,process:{argv:['node',f,process.argv[2]]},__dirname:path.dirname(f),console},{filename:f});
NODE
node perf/historical-reopen.cjs . > "$OUT/historical-reopen.json"
node engine-src/build.cjs --check > "$OUT/engine-build.txt"
echo 'Engine source generation exact: PASS' >> "$OUT/engine-build.txt"
node scripts/prepare-release.cjs --check > "$OUT/release-fingerprint.txt"
echo 'Release fingerprint exact: PASS' >> "$OUT/release-fingerprint.txt"
node --test --test-reporter=tap tests/unit/*.js > "$OUT/unit.tap" 2>&1
tail -9 "$OUT/unit.tap"
test -z "$(git status --porcelain)"
echo COMPLETE
