#!/usr/bin/env bash
# Offline fixtures only. Run from repository root with a full-history checkout.
set -uo pipefail
export CHROMIUM="${CHROMIUM:-/usr/bin/chromium}"
out=${1:-/tmp/dp-terminal-tests}
mkdir -p "$out"
failed=0
check(){
 local name=$1
 shift
 if "$@" >"$out/$name.txt" 2>&1; then echo "PASS $name";else echo "FAIL $name";failed=1;fi
}
check engine node engine-src/build.cjs --check
check release node scripts/prepare-release.cjs --check
check unit node --test tests/unit/*.js
for f in tests/test_foreign_annual.py tests/test_claude_reference_quote.py tests/test_valuation.py tests/smoke*.py; do
 check "$(basename "$f" .py)" python -u "$f"
done
check reviewed_rules python -m unittest research19.test_review.Rules
exit "$failed"
