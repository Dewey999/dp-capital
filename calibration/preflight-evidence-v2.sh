#!/usr/bin/env bash
# Read-only cloud preflight; local scratch only, no production deploy or mutation.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
base=6d0d237d117bc505bd1ede67cf7b3a2acb8e624d
project=tracker-807d7
region=us-central1
stage=$(mktemp -d "$HOME/dp-evidence-preflight.XXXXXX")
chmod 700 "$stage"
echo "Private preflight directory: $stage"
git diff --quiet && git diff --cached --quiet
git merge-base --is-ancestor "$base" HEAD
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$base"
git diff --check "$base" HEAD
test "$(git hash-object v9-engine.js)" = 8b7d701991de17eb0adc3371bd5dc988fdabbcbe
test "$(git hash-object v9-engine-refactor.js)" = edfb8af681e060509169250bdb1f7025da59d022
test "$(git hash-object assets/js/market-intelligence.js)" = d110f2ea3312f14f282eaea7d1b89f231ff5187d
test "$(git hash-object quant-layer.js)" = 339f560190a522d597537a2719cc080566469563
test "$(cat v9-engine.js calibration/collector/policies.js calibration/evaluator/replay.cjs calibration/evaluator/validation.py | sha256sum | cut -d' ' -f1)" = "$(node -p "require('./calibration/collector/contract.json').digest")"
node engine-src/build.cjs --check
python3 -m venv "$stage/venv"
source "$stage/venv/bin/activate"
python -m pip -q install -r calibration/evaluator/requirements.txt
npm ci --prefix calibration/collector --omit=dev --no-audit --no-fund
node --check engine-performance-refactor.js
node --test calibration/collector/test*.js
(cd calibration/evaluator && python -m unittest discover -v)
mkdir -p "$stage/evaluator/research/assets/js" "$stage/evaluator/research/calibration/collector"
cp calibration/evaluator/{worker,scoring,continuous,job,store,validation,research_queue,performance,performance_learning,evidence_v2,trial_budget}.py calibration/evaluator/{replay.cjs,requirements.txt} v9-engine.js calibration/collector/{policies.js,contract.json} "$stage/evaluator/"
cp calibration/evaluator/Dockerfile.evidence-v2 "$stage/evaluator/Dockerfile"
cp v9-engine-refactor.js quant-layer.js "$stage/evaluator/research/"
cp assets/js/market-intelligence.js "$stage/evaluator/research/assets/js/"
cp calibration/collector/{policies.js,evidence-v2.cjs,evidence-replay.cjs} "$stage/evaluator/research/calibration/collector/"
printf '{"mode":"contract"}' | node "$stage/evaluator/research/calibration/collector/evidence-replay.cjs"
echo
echo "ALL LOCAL TESTS AND STAGING PASSED."
# Read the exact deployed market proxy source from its existing Cloud Functions
# build source. Never print function env/config or any API keys.
gcloud functions describe dpCapitalV1Api --gen2 --project="$project" --region="$region" --format=json > "$stage/market-function.json"
python - "$stage" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
j=json.loads((p/"market-function.json").read_text())
s=j.get("buildConfig",{}).get("source",{}).get("storageSource",{})
assert s.get("bucket") and s.get("object"),"No readable source storage reference"
u="gs://"+s["bucket"]+"/"+s["object"]
if s.get("generation"):u+="#"+str(s["generation"])
(p/"market-source-uri").write_text(u)
print("Market proxy source reference found; metadata kept private.")
PY
gcloud storage cp "$(cat "$stage/market-source-uri")" "$stage/market-source.zip" --quiet
python - "$stage" <<'PY'
import ast,re,sys,zipfile
from pathlib import Path
p=Path(sys.argv[1])
with zipfile.ZipFile(p/"market-source.zip") as z:
    files=[n for n in z.namelist() if n.rsplit("/",1)[-1]=="market.py"]
    assert len(files)==1,"Expected exactly one market.py; inspect private source archive"
    src=z.read(files[0]).decode();lines=src.splitlines()
tree=ast.parse(src)
print("=== MARKET PROXY HISTORY AUDIT (sanitized relevant source) ===")
for f in ast.walk(tree):
    if not isinstance(f,(ast.FunctionDef,ast.AsyncFunctionDef)):continue
    body="\n".join(lines[f.lineno-1:f.end_lineno])
    if not re.search(r"adjustment|timeframe|completed|calendar|history",body,re.I):continue
    if not re.search(r"bar|history|market|calendar",f.name,re.I):continue
    print(f"--- {f.name} lines {f.lineno}-{f.end_lineno} ---")
    for i in range(f.lineno-1,min(f.end_lineno,f.lineno+180)):
        line=lines[i]
        if re.search(r"secret|password|authorization|bearer|api[_ -]?key|token|credential|headers|environ",line,re.I):
            print(f"{i+1}: [redacted credential-related line]")
        else:
            # Long literal strings may be sensitive; no source archive leaves Cloud Shell.
            line=re.sub(r"(['\"])[A-Za-z0-9_+/=.-]{32,}\1","[redacted long literal]",line)
            print(f"{i+1}: {line}")
print("=== END MARKET PROXY HISTORY AUDIT ===")
PY
echo "PREFLIGHT COMPLETE — no cloud resources or production branches changed."
