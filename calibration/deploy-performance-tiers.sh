#!/usr/bin/env bash
# Deploy only the independent reporting evaluator and the approved frontend.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
base=440642926f4961173c99bcb75c54ed48b35f4309
project=tracker-807d7
region=us-central1
job=dp-level-evaluator
schedule=dp-level-evaluator-daily
commit=$(git rev-parse HEAD)
stage=$(mktemp -d "$HOME/dp-tier-release.XXXXXX")
export CLOUDSDK_CORE_PROJECT="$project"
echo "Release review directory: $stage"
git diff --quiet && git diff --cached --quiet
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$base"
git merge-base --is-ancestor "$base" "$commit"
# The only changes are presentation, isolated aggregation, documentation and tests.
git diff --name-only "$base" "$commit" | while IFS= read -r f; do
 case "$f" in
 index.html|engine-performance.js|calibration/evaluator/performance.py|calibration/evaluator/test_performance_tiers.py|calibration/deploy-performance-tiers.sh|calibration/PERFORMANCE.md) ;;
 *) echo "Unexpected changed file: $f"; exit 1;;
 esac
done
test "$(git hash-object v9-engine.js)" = 8b7d701991de17eb0adc3371bd5dc988fdabbcbe
test "$(git hash-object calibration/evaluator/performance.py)" = d87b64d3de0be79c718df762d83f8ea0bffe45b8
test "$(git hash-object calibration/evaluator/test_performance_tiers.py)" = cb13d031a6fa2a2866497666c1f75adecf83ad9f
python3 - "$base" <<'PY'
import subprocess,sys
from pathlib import Path
def unchanged(path,start,end):
    old=subprocess.check_output(['git','show',sys.argv[1]+':'+path],text=True)
    new=Path(path).read_text()
    def section(s):return s[s.index(start):s.index(end,s.index(start))]
    assert section(old)==section(new),path+' protected section changed'
unchanged('calibration/evaluator/performance.py','def classify(','def counts()')
unchanged('engine-performance.js',' function capture(',' const visible=')
unchanged('index.html','<nav id="proNav"','</nav>')
print('Outcome rules, capture logic and main navigation unchanged.')
PY
git diff --check "$base" "$commit"
gcloud auth print-access-token >/dev/null
if command -v gh >/dev/null && gh auth status --hostname github.com >/dev/null 2>&1; then gh auth setup-git --hostname github.com;fi
python3 -m venv "$stage/venv"
source "$stage/venv/bin/activate"
python -m pip -q install -r calibration/evaluator/requirements.txt
npm ci --prefix calibration/collector --omit=dev --no-audit --no-fund
node --check engine-performance.js
node --test calibration/collector/test*.js
(cd calibration/evaluator && python -m unittest discover -v)
test "$(cat v9-engine.js calibration/collector/policies.js calibration/evaluator/replay.cjs calibration/evaluator/validation.py | sha256sum | cut -d' ' -f1)" = "$(node -p "require('./calibration/collector/contract.json').digest")"
git push --dry-run origin HEAD:main
# Reuse the live job and its existing configuration. No new scheduler, API or IAM changes.
gcloud run jobs describe "$job" --region="$region" --project="$project" --format=json > "$stage/job.json"
gcloud scheduler jobs describe "$schedule" --location="$region" --project="$project" --format='value(state)' | grep -qx ENABLED
python - "$stage" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1]);j=json.loads((p/'job.json').read_text())
def find(v):
    if isinstance(v,dict):
        if isinstance(v.get('image'),str):return v['image']
        for x in v.values():
            if result:=find(x):return result
    if isinstance(v,list):
        for x in v:
            if result:=find(x):return result
old=find(j)
assert old,'Previous job image not found'
(p/'previous-image').write_text(old)
PY
mkdir "$stage/evaluator"
cp calibration/evaluator/{worker,scoring,continuous,job,store,validation,research_queue,performance}.py calibration/evaluator/replay.cjs calibration/evaluator/Dockerfile calibration/evaluator/requirements.txt v9-engine.js calibration/collector/policies.js calibration/collector/contract.json "$stage/evaluator/"
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$base"
attempted=0
published=0
rollback(){
 result=$?
 trap - EXIT
 if ((result!=0 && attempted==1 && published==0));then
    gcloud run jobs update "$job" --region="$region" --project="$project" --image="$(cat "$stage/previous-image")" --quiet || echo "Job rollback requires manual review."
 fi
 exit "$result"
}
trap rollback EXIT
attempted=1
gcloud run jobs deploy "$job" --region="$region" --project="$project" --source="$stage/evaluator" --quiet
gcloud run jobs describe "$job" --region="$region" --project="$project" --format=json > "$stage/new-job.json"
python - "$stage" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1]);j=json.loads((p/'new-job.json').read_text())
assert any(x.get('type')=='Ready' and x.get('status')=='True' for x in j.get('status',{}).get('conditions',[])), 'Cloud Run job readiness not confirmed'
PY
gcloud scheduler jobs describe "$schedule" --location="$region" --project="$project" --format='value(state)' | grep -qx ENABLED
for path in policy performance;do
 test "$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "https://us-central1-tracker-807d7.cloudfunctions.net/engineProgress/$path")" = 401
done
# Do not manually run the optimizer or insert simulated production observations.
# Normal scheduled processing migrates tier labels from original snapshots.
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$base"
git push origin HEAD:main
published=1
echo "V2 tier reporting deployed; GitHub commit: $commit"
for n in $(seq 1 18);do
 if curl -fsS --max-time 15 "https://dewey999.github.io/dp-capital/?tier=$commit-$n" -o "$stage/pages.html" && grep -Fq 'engine-performance.js?v=2.0-tiers1' "$stage/pages.html";then
    echo "Production frontend publication verified."
    echo "Existing engine, outcome rules, API and scheduler unchanged. Next scheduled evaluator run will generate tier summaries."
    exit 0
 fi
 sleep 10
done
echo "Backend deployment and GitHub push succeeded; Pages publication not yet verified."
exit 2
