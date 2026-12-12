#!/usr/bin/env bash
# Additive checkpoint only. No deployments, schedule changes, IAM edits or deletions.
set -Eeuo pipefail
umask 077
cd "$(dirname "$0")/.."
project=tracker-807d7
region=us-central1
base=b314eab95664367732c006e6192947868d2c2a24
git cat-file -e "$base^{commit}"
stage=$(mktemp -d "$HOME/dp-unified-checkpoint.XXXXXX")
echo "Private checkpoint directory: $stage"
git archive "$base" calibration | tar -x -C "$stage"
git bundle create "$stage/history.bundle" --all >/dev/null
git bundle verify "$stage/history.bundle" >/dev/null
gcloud scheduler jobs describe dp-level-evaluator-daily --location="$region" --project="$project" --format=json > "$stage/schedule.json"
gcloud run jobs describe dp-level-evaluator --region="$region" --project="$project" --format=json > "$stage/job.json"
for fn in dpCapitalV1Api engineProgress collectOwnerLevels collectAccountLevels; do
 gcloud functions describe "$fn" --gen2 --region="$region" --project="$project" --format=json > "$stage/$fn.json"
 uri=$(python3 - "$stage/$fn.json" <<'PY'
import json,sys
s=json.load(open(sys.argv[1]))["buildConfig"]["source"]["storageSource"]
print("gs://"+s["bucket"]+"/"+s["object"]+("#"+str(s["generation"]) if s.get("generation") else ""))
PY
)
 gcloud storage cp "$uri" "$stage/$fn.zip" --quiet >/dev/null
done
for suffix in '' '-recovery'; do
 b="gs://$project-engine-study$suffix"
 gcloud storage buckets describe "$b" --format=json > "$stage/bucket$suffix.json"
 gcloud storage buckets get-iam-policy "$b" --format=json > "$stage/iam$suffix.json"
done
python3 -m venv "$stage/venv"
"$stage/venv/bin/python" -m pip install -q 'google-cloud-storage>=2.18,<4' 'requests>=2.32,<3'
"$stage/venv/bin/python" - "$stage" <<'PY'
import ast,hashlib,json,sys,zipfile,re
from pathlib import Path
p=Path(sys.argv[1])
sys.path.insert(0,str(p/"calibration"))
import recovery as r
from google.cloud import storage
from google.oauth2.credentials import Credentials
from google.api_core.exceptions import PreconditionFailed
client=storage.Client(project=r.PROJECT,credentials=Credentials(r.token()))
live=client.bucket(r.NAME)
backup=client.bucket(r.NAME+"-recovery")
for suffix in ["","-recovery"]:
    iam=json.loads((p/("iam"+suffix+".json")).read_text())
    if any(m in ("allUsers","allAuthenticatedUsers") for b in iam["bindings"] for m in b["members"]):
        raise SystemExit("Public bucket access detected. Stop.")
prefix="unified-checkpoints/"+p.name
def inventory(bucket):
    return list(bucket.list_blobs(versions=True))
original=inventory(backup)
before=inventory(live)
if not before:raise SystemExit("Unexpected empty study bucket")
for bucket,items in [(backup,original),(live,before)]:
    manifest=[]
    for b in items:
        if not b.crc32c:raise SystemExit("Missing source checksum")
        target="unified-objects/"+hashlib.sha256(f"{bucket.name}/{b.name}#{b.generation}".encode()).hexdigest()
        if bucket.name==backup.name and b.name.startswith(("unified-objects/","unified-checkpoints/")):continue
        copy=backup.get_blob(target)
        if not copy:
            try:copy=bucket.copy_blob(b,backup,target,source_generation=int(b.generation),if_generation_match=0)
            except PreconditionFailed:copy=backup.get_blob(target)
        if not copy or (copy.crc32c,copy.size)!=(b.crc32c,b.size):raise RuntimeError("Backup verification failed")
        manifest.append([b.name,b.generation,b.size,b.crc32c,target,copy.generation,b.metadata])
    r.verified_json(backup,prefix+"/"+bucket.name+".json",manifest)
    print("Verified",bucket.name,len(manifest),"object generations",flush=True)
r.verified_json(backup,prefix+"/rules.json",r.db(".settings/rules"))
queues=0
for account in ["optionsTracker",*["users/"+uid+"/optionsTracker" for uid in (r.db("users",True) or {})]]:
    queue=r.db(account+"/researchSharing/queue")
    if queue:
        r.verified_json(backup,prefix+"/queues/"+hashlib.sha256(account.encode()).hexdigest()+".json",{"path":account,"queue":queue})
        queues+=len(queue)
pointer=live.get_blob("engine/state.json")
if not pointer:raise SystemExit("No active state pointer. Inspect legacy state before proceeding.")
data=pointer.download_as_bytes(if_generation_match=pointer.generation)
state=json.loads(data)
row=next((a for a in manifest if a[0]==pointer.name and str(a[1])==str(pointer.generation)),None)
if not row or backup.blob(row[4],generation=row[5]).download_as_bytes()!=data:raise SystemExit("Policy changed or recovery copy failed")
(p/"policy.json").write_bytes(data)
job=json.loads((p/"job.json").read_text())
image=job["spec"]["template"]["spec"]["template"]["spec"]["containers"][0]["image"]
schedule=json.loads((p/"schedule.json").read_text())["state"]
print("=== DP UNIFIED CHECKPOINT ===")
print("Policy",json.dumps({k:state["policy"][k] for k in ("id","params")},sort_keys=True))
print("State generation",pointer.generation,"scheduler",schedule,"queued records",queues,"image pinned", "@sha256:" in image)
for f in sorted(p.glob("*.zip")):
    with zipfile.ZipFile(f) as z:
        if z.testzip():raise SystemExit("Corrupt function source")
        if f.stem!="dpCapitalV1Api":continue
        filename,=[n for n in z.namelist() if n.split("/")[-1]=="market.py"]
        raw=z.read(filename)
        print("Market SHA256",hashlib.sha256(raw).hexdigest())
        tree=ast.parse(raw)
        for fn in ast.walk(tree):
            if not isinstance(fn,ast.FunctionDef):continue
            constants={n.value for n in ast.walk(fn) if isinstance(n,ast.Constant) and isinstance(n.value,str)}
            flags=sorted(constants & {"adjustment","split","all","raw","iex","sip","1Day","timeframe","historySource","bars","historyOnly","calendar","provenance","adjustmentBasis","basisId"})
            if set(flags)&{"adjustment","1Day","bars","historySource","historyOnly"}:
                print("Market function",fn.name,"flags",flags)
print("Checkpoint",prefix,"verified. No services changed.")
PY
