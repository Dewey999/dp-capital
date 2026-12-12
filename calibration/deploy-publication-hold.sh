#!/usr/bin/env bash
# Release only the tested publication hold; leave scheduler, evaluator and policy unchanged.
set -Eeuo pipefail
umask 077
cd "$(dirname "$0")/.."
base=eadba6e63dd6fdff643abb1cd25eb9452abb9834
tested=a66a5f4fdce571e30eb55c542265041dca2da9bb
project=tracker-807d7
region=us-central1
bucket=gs://tracker-807d7-engine-study
api=engineProgress
stage=$(mktemp -d "$HOME/dp-publication-hold.XXXXXX")
echo "Private rollback checkpoint: $stage"
git diff --quiet && git diff --cached --quiet
git merge-base --is-ancestor "$tested" HEAD
git diff --exit-code "$tested" HEAD -- calibration/collector
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$base"
gcloud auth print-access-token >/dev/null
gcloud functions describe "$api" --gen2 --project="$project" --region="$region" --format=json > "$stage/api-before.json"
gcloud scheduler jobs describe dp-level-evaluator-daily --project="$project" --location="$region" --format=json > "$stage/scheduler-before.json"
gcloud run jobs describe dp-level-evaluator --project="$project" --region="$region" --format=json > "$stage/job-before.json"
gcloud storage cat "$bucket/engine/state.json" > "$stage/policy-before.json"
python3 - "$stage" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
f=json.loads((p/"api-before.json").read_text())
assert f.get("state")=="ACTIVE" and f["buildConfig"]["runtime"]=="nodejs22"
assert f["buildConfig"]["entryPoint"]=="engineProgress"
s=f["buildConfig"].get("sourceProvenance",{}).get("resolvedStorageSource") or f["buildConfig"]["source"]["storageSource"]
assert s.get("generation"),"Source must be generation pinned"
(p/"source-before").write_text("gs://"+s["bucket"]+"/"+s["object"]+"#"+str(s["generation"]))
c=json.loads((p/"scheduler-before.json").read_text())
assert c["state"]=="ENABLED" and c["schedule"]=="15 6 * * *" and c["timeZone"]=="America/New_York"
PY
gcloud storage cp "$(cat "$stage/source-before")" "$stage/api-before.zip" --quiet
mkdir "$stage/rollback" "$stage/next"
unzip -q "$stage/api-before.zip" -d "$stage/rollback"
cp -a "$stage/rollback/." "$stage/next/"
git show "$base:calibration/collector/service.js" > "$stage/service-base.js"
git show "$tested:calibration/collector/service.js" > "$stage/service-tested.js"
if cmp -s "$stage/rollback/service.js" "$stage/service-tested.js"; then
  echo "Publication hold already deployed."
  exit 0
fi
cmp "$stage/rollback/service.js" "$stage/service-base.js"
cmp "$stage/rollback/contract.json" calibration/collector/contract.json
cp "$stage/service-tested.js" "$stage/next/service.js"
node --check "$stage/next/service.js"
echo "Verified deployed source. Only service.js will change."
attempted=0
rollback_on_error(){
  code=$?
  trap - EXIT
  if (( code && attempted )); then
    echo "Release verification failed; restoring exact previous source from $stage/rollback"
    gcloud functions deploy "$api" --gen2 --project="$project" --region="$region" --source="$stage/rollback" --quiet || {
      echo "Automatic rollback failed. Preserve checkpoint: $stage"
      exit 2
    }
  fi
  exit "$code"
}
trap rollback_on_error EXIT
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$base"
attempted=1
gcloud functions deploy "$api" --gen2 --project="$project" --region="$region" --source="$stage/next" --quiet
gcloud functions describe "$api" --gen2 --project="$project" --region="$region" --format=json > "$stage/api-after.json"
gcloud scheduler jobs describe dp-level-evaluator-daily --project="$project" --location="$region" --format=json > "$stage/scheduler-after.json"
gcloud run jobs describe dp-level-evaluator --project="$project" --region="$region" --format=json > "$stage/job-after.json"
gcloud storage cat "$bucket/engine/state.json" > "$stage/policy-after.json"
python3 - "$stage" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
read=lambda name:json.loads((p/name).read_text())
a,b=[read("api-"+s+".json") for s in ("before","after")]
assert b["state"]=="ACTIVE"
for k in ("runtime","entryPoint","serviceAccount","environmentVariables","workerPool","dockerRepository"):
    assert a["buildConfig"].get(k)==b["buildConfig"].get(k),"Build configuration changed: "+k
for k in ("serviceAccountEmail","environmentVariables","secretEnvironmentVariables","secretVolumes","timeoutSeconds","availableMemory","availableCpu","minInstanceCount","maxInstanceCount","maxInstanceRequestConcurrency","ingressSettings","vpcConnector","vpcConnectorEgressSettings"):
    assert a["serviceConfig"].get(k)==b["serviceConfig"].get(k),"Service configuration changed: "+k
s=b["buildConfig"].get("sourceProvenance",{}).get("resolvedStorageSource") or b["buildConfig"]["source"]["storageSource"]
assert s.get("generation")
(p/"source-after").write_text("gs://"+s["bucket"]+"/"+s["object"]+"#"+str(s["generation"]))
x,y=[read("scheduler-"+s+".json") for s in ("before","after")]
for k in ("schedule","timeZone","state","httpTarget","retryConfig","attemptDeadline"):
    assert x.get(k)==y.get(k),"Scheduler changed: "+k
x,y=[read("job-"+s+".json") for s in ("before","after")]
assert x["spec"]==y["spec"],"Evaluator specification changed"
assert read("policy-before.json")==read("policy-after.json"),"Active policy changed"
PY
gcloud storage cp "$(cat "$stage/source-after")" "$stage/api-after.zip" --quiet
python3 - "$stage" <<'PY'
import sys,zipfile
from pathlib import Path
p=Path(sys.argv[1])
with zipfile.ZipFile(p/"api-after.zip") as z:
    assert z.read("service.js")== (p/"service-tested.js").read_bytes()
    assert z.read("contract.json")== (p/"rollback/contract.json").read_bytes()
print("Deployed publication hold and frozen contract verified.")
PY
for path in policy summary performance; do
  test "$(curl -sS --max-time 20 -o /dev/null -w "%{http_code}" "https://us-central1-tracker-807d7.cloudfunctions.net/engineProgress/$path")" = 401
done
attempted=0
echo "SUCCESS: API publication hold active; policy, evaluator, scheduler and authentication preserved."
echo "Checkpoint retained: $stage"
