#!/usr/bin/env bash
# Reversible pause. No secret values, database records, job definitions or IAM grants are printed.
set -Eeuo pipefail
umask 077
cd "$(dirname "$0")/.."
stage=${1:?Pass the existing private checkpoint directory}
test -f "$stage/policy.json"
test -f "$stage/history.bundle"
py="$stage/venv/bin/python"
project=tracker-807d7
region=us-central1
job=dp-level-evaluator
schedule=dp-level-evaluator-daily
node engine-src/build.cjs --check
node --test tests/unit/test*.js > "$stage/unified-tests.log" || { tail -30 "$stage/unified-tests.log"; exit 1; }
node - "$stage/policy.json" <<'JS'
const assert=require('node:assert/strict'),fs=require('node:fs');
const a=JSON.parse(fs.readFileSync(process.argv[2])).policy;
const b=require('./v9-engine-refactor').structuralPolicy;
assert.equal(a.id,b.id);assert.deepEqual(a.params,b.params);
console.log('Pinned policy and dashboard tests passed.');
JS
out=$(mktemp -d "$stage/cutover.XXXXXX")
gcloud scheduler jobs describe "$schedule" --project="$project" --location="$region" --format=json > "$out/schedule.json"
gcloud run jobs describe "$job" --project="$project" --region="$region" --format=json > "$out/job.json"
gcloud functions describe dpCapitalV1Api --gen2 --project="$project" --region="$region" --format=json > "$out/market.json"
"$py" - "$stage" "$out" <<'PY'
import sys,json,hashlib,zipfile
from pathlib import Path
p,out=map(Path,sys.argv[1:])
def load(path):return json.loads(path.read_bytes())
def source(path):return load(path)["buildConfig"]["source"]["storageSource"]
assert source(out/"market.json")==source(p/"dpCapitalV1Api.json"),"Changed market proxy"
with zipfile.ZipFile(p/"dpCapitalV1Api.zip") as z:
 f,=[n for n in z.namelist() if n.split("/")[-1]=="market.py"]
 assert hashlib.sha256(z.read(f)).hexdigest()=="8629c711c887cec69e36b22fb5bf3f3e22988fe6affbbd56205521df012113bb"
assert load(p/"job.json")["spec"]==load(out/"job.json")["spec"],"Job changed"
a=load(out/"schedule.json")
assert a["state"] in ("ENABLED","PAUSED") and a["httpTarget"]==load(p/"schedule.json")["httpTarget"]
assert "dp-level-evaluator:run" in a["httpTarget"]["uri"],"Unrecognized scheduler target"
sys.path.insert(0,str(p/"calibration"))
import recovery as r
client=r.storage.Client(project=r.PROJECT,credentials=r.Credentials(r.token()))
live=client.bucket(r.NAME)
assert r.load(live,"engine/state.json")==load(p/"policy.json"),"Active policy changed"
assert r.load(client.bucket(r.NAME+"-recovery"),"unified-checkpoints/"+p.name+"/"+r.NAME+".json"),"No verified backup"
PY
if [[ $(gcloud scheduler jobs describe "$schedule" --project="$project" --location="$region" --format='value(state)') == ENABLED ]]; then
 gcloud scheduler jobs pause "$schedule" --project="$project" --location="$region"
fi
test "$(gcloud scheduler jobs describe "$schedule" --project="$project" --location="$region" --format='value(state)')" = PAUSED
echo "=== DP CUTOVER ==="
echo "Evaluator schedule PAUSED. Job and prior images retained."
gcloud run jobs describe "$job" --project="$project" --region="$region" --format='value(status.latestCreatedExecution.completionStatus)'
"$py" - "$stage" "$out" <<'PY'
import sys,json,time
from pathlib import Path
p,out=map(Path,sys.argv[1:])
sys.path.insert(0,str(p/"calibration"))
import recovery as r
client=r.storage.Client(project=r.PROJECT,credentials=r.Credentials(r.token()))
live=client.bucket(r.NAME)
if (r.load(live,"config/evaluation-lease.json") or {}).get("until",0)>time.time():raise SystemExit("Active execution lease. Wait for completion and rerun.")
backup=client.bucket(r.NAME+"-recovery")
prefix="unified-checkpoints/"+p.name+"/"+out.name
r.snapshot(live,backup,prefix,out)
if list(backup.list_blobs(prefix=prefix+"/queues/",max_results=1)):raise SystemExit("Pending study queue, keep collectors available")
if r.load(live,"engine/state.json")!=json.loads((p/"policy.json").read_bytes()):raise SystemExit("State changed")
print("Recovery verified. No queued study records.")
PY
echo "Running local, one-time historical comparison."
if "$py" offline/fetch-quant-history.py "$out/history.json"; then
 node offline/replay.cjs "$out/history.json" "$out/metrics.jsonl"
else
 echo "Data unavailable. Historical comparison incomplete."
fi
echo "=== END DP CUTOVER ==="
