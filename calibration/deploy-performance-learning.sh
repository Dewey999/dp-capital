#!/usr/bin/env bash
# Job-only shadow release. No changes to database, functions, IAM or scheduler.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
base=19de56f91924b20222fec027817c092ac2f38af8
project=tracker-807d7
region=us-central1
job=dp-level-evaluator
schedule=dp-level-evaluator-daily
commit=$(git rev-parse HEAD)
stage=$(mktemp -d "$HOME/dp-learning-release.XXXXXX")
chmod 700 "$stage"
echo "Private release checkpoint: $stage"
git diff --quiet && git diff --cached --quiet
git merge-base --is-ancestor "$base" "$commit"
check_main(){ test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$base"; }
check_main
git diff --check "$base" "$commit"
git diff --name-only "$base" "$commit" | while IFS= read -r f; do
 case "$f" in
 calibration/evaluator/continuous.py|calibration/evaluator/performance_learning.py|calibration/evaluator/test_performance_learning.py|calibration/evaluator/test_performance_learning_integration.py|calibration/PERFORMANCE-LEARNING.md|calibration/stage-performance-learning.sh|calibration/deploy-performance-learning.sh) ;;
 *) echo "Unexpected changed file: $f"; exit 1;;
 esac
done
test "$(git hash-object v9-engine.js)" = 8b7d701991de17eb0adc3371bd5dc988fdabbcbe
test "$(cat v9-engine.js calibration/collector/policies.js calibration/evaluator/replay.cjs calibration/evaluator/validation.py | sha256sum | cut -d\  -f1)" = "$(node -p "require('./calibration/collector/contract.json').digest")"
gcloud auth print-access-token >/dev/null
if command -v gh >/dev/null && gh auth status --hostname github.com >/dev/null 2>&1; then gh auth setup-git --hostname github.com; fi
python3 -m venv "$stage/venv"
source "$stage/venv/bin/activate"
python -m pip -q install -r calibration/evaluator/requirements.txt
npm ci --prefix calibration/collector --omit=dev --no-audit --no-fund
node --test calibration/collector/test*.js
(cd calibration/evaluator && python -m unittest discover -v)
git push --dry-run origin HEAD:main
gcloud run jobs describe "$job" --project="$project" --region="$region" --format=json > "$stage/job.json"
gcloud scheduler jobs describe "$schedule" --project="$project" --location="$region" --format="value(state)" | grep -qx ENABLED
python - "$stage" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1]); j=json.loads((p/"job.json").read_text())
containers=j["spec"]["template"]["spec"]["template"]["spec"]["containers"]
assert len(containers)==1, "Unexpected evaluator container count"
c=containers[0]
assert not any(e.get("name")=="PERFORMANCE_LEARNING_MODE" for e in c.get("env",[])), "Expected shadow default; review existing flag before deployment"
assert any(x.get("type")=="Ready" and x.get("status")=="True" for x in j.get("status",{}).get("conditions",[])), "Existing job not ready"
(p/"old-image").write_text(c["image"])
PY
old=$(cat "$stage/old-image")
if [[ "$old" != *-docker.pkg.dev/* ]]; then echo "Expected existing Artifact Registry image; no deployment performed"; exit 1; fi
repo="${old%@*}"; repo="${repo%:*}"
if [[ "$old" == *@sha256:* ]]; then previous="$old"; else
 digest=$(gcloud artifacts docker images describe "$old" --project="$project" --format="value(image_summary.digest)")
 [[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]
 previous="$repo@$digest"
fi
printf "%s\n" "$previous" > "$stage/previous-image"
mkdir "$stage/evaluator"
cp calibration/evaluator/{worker,scoring,continuous,job,store,validation,research_queue,performance,performance_learning}.py calibration/evaluator/{replay.cjs,Dockerfile,requirements.txt} v9-engine.js calibration/collector/{policies.js,contract.json} "$stage/evaluator/"
tag="$repo:performance-learning-${commit:0:12}-$(date +%s)"
gcloud builds submit "$stage/evaluator" --project="$project" --tag="$tag" --quiet
digest=$(gcloud artifacts docker images describe "$tag" --project="$project" --format="value(image_summary.digest)")
[[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]
image="$repo@$digest"
printf "%s\n" "$image" > "$stage/new-image"
check_main
current=$(gcloud run jobs describe "$job" --project="$project" --region="$region" --format=json | python -c 'import json,sys; print(json.load(sys.stdin)["spec"]["template"]["spec"]["template"]["spec"]["containers"][0]["image"])')
test "$current" = "$old"
attempted=0; published=0
rollback(){
 result=$?; trap - EXIT
 if ((result!=0 && attempted==1 && published==0)); then
  echo "Release failed; checking rollback safety."
  live=$(gcloud run jobs describe "$job" --project="$project" --region="$region" --format=json | python -c 'import json,sys; print(json.load(sys.stdin)["spec"]["template"]["spec"]["template"]["spec"]["containers"][0]["image"])') || live=""
  if [[ "$live" == "$image" ]]; then
   gcloud run jobs update "$job" --project="$project" --region="$region" --image="$previous" --quiet || echo "Automatic rollback failed; use checkpoint $stage/previous-image"
  elif [[ "$live" != "$old" && "$live" != "$previous" ]]; then echo "Job changed concurrently or is unavailable; manual review required: $stage"; fi
 fi
 exit "$result"
}
trap rollback EXIT
attempted=1
gcloud run jobs update "$job" --project="$project" --region="$region" --image="$image" --quiet
gcloud run jobs describe "$job" --project="$project" --region="$region" --format=json > "$stage/new-job.json"
python - "$stage" <<'PY'
import json,sys,copy
from pathlib import Path
p=Path(sys.argv[1]);old=json.loads((p/"job.json").read_text());new=json.loads((p/"new-job.json").read_text())
assert any(x.get("type")=="Ready" and x.get("status")=="True" for x in new.get("status",{}).get("conditions",[])), "Job readiness not confirmed"
assert new["spec"]["template"]["spec"]["template"]["spec"]["containers"][0]["image"]==(p/"new-image").read_text().strip(), "Unexpected deployed image"
def protected(j):
    s=copy.deepcopy(j["spec"]["template"]["spec"]);t=s["template"];t.pop("metadata",None)
    for c in t["spec"]["containers"]:c.pop("image",None)
    return s
assert protected(old)==protected(new), "Existing job configuration changed; inspect checkpoint"
PY
gcloud scheduler jobs describe "$schedule" --project="$project" --location="$region" --format="value(state)" | grep -qx ENABLED
for path in policy performance; do
 test "$(curl -sS --max-time 20 -o /dev/null -w "%{http_code}" "https://us-central1-tracker-807d7.cloudfunctions.net/engineProgress/$path")" = 401
done
check_main
git push origin HEAD:main
published=1
echo "SUCCESS: shadow evaluator released; commit $commit"
echo "Rollback image: $previous"
echo "No manual optimizer run; next normal scheduled evaluation will collect the shadow report when sufficient evidence exists."
echo "Frontend, engine calculation contract, existing cloud configuration and production policy unchanged."
