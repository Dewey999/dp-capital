#!/usr/bin/env bash
# Assemble and smoke-test the exact evaluator and function sources before upload.
set -Eeuo pipefail
cd "$(dirname "$0")"
stage=$(realpath "${1:?empty staging directory required}")
py=${2:-python3}
mkdir "$stage/collector" "$stage/evaluator"
e="$stage/evaluator"
mkdir -p "$e/research/assets/js" "$e/research/calibration/collector"
test "$(cat ../v9-engine.js collector/policies.js evaluator/replay.cjs evaluator/validation.py | sha256sum | cut -d' ' -f1)" = "$(node -p "require('./collector/contract.json').digest")"
cp collector/{index,contributions,policies,registry,schema,service,performance-service}.js collector/{contract.json,package.json,package-lock.json} "$stage/collector/"
cp evaluator/{worker,scoring,continuous,job,store,validation,research_queue,performance,performance_learning,evidence_v2,trial_budget}.py evaluator/{replay.cjs,requirements.txt} ../v9-engine.js collector/{policies.js,contract.json} "$e/"
cp evaluator/Dockerfile.evidence-v2 "$e/Dockerfile"
cp ../v9-engine-refactor.js ../quant-layer.js "$e/research/"
cp collector/{policies.js,evidence-v2.cjs,evidence-replay.cjs} "$e/research/calibration/collector/"
# V2 includes browser UI bytes in its digest. Require the original Git object.
git cat-file blob d110f2ea3312f14f282eaea7d1b89f231ff5187d > "$e/research/assets/js/market-intelligence.js"
(cd "$e" && PYTHONDONTWRITEBYTECODE=1 "$py" - <<'PY'
import job, performance, performance_learning, trial_budget, evidence_v2
if evidence_v2.invoke("contract")["contract"] != "70379385f7157f6c3d6814fbdad906bef0504072eb3a0aaa216809df9ae4bb35":
    raise SystemExit("Frozen evidence-v2 mismatch")
PY
)
(cd "$stage/collector" && npm ci --omit=dev --no-audit --no-fund --ignore-scripts && node -e "require('./index');require('./performance-service')")
rm -rf "$stage/collector/node_modules"
