#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
expected="$(node -p "require('./calibration/collector/contract.json').digest")"
actual="$(cat v9-engine.js calibration/collector/policies.js calibration/evaluator/replay.cjs calibration/evaluator/validation.py | sha256sum | cut -d' ' -f1)"
test "$actual" = "$expected"
stage="$(mktemp -d "${TMPDIR:-/tmp}/dp-performance-learning.XXXXXX")"
cp calibration/evaluator/{worker,scoring,continuous,job,store,validation,research_queue,performance,performance_learning}.py calibration/evaluator/{replay.cjs,Dockerfile,requirements.txt} v9-engine.js calibration/collector/{policies.js,contract.json} "$stage/"
printf 'Local evaluator staging directory (not deployed): %s\n' "$stage"
