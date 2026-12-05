"""Cloud Shell release backup, bootstrap and owner-operated recovery."""
import hashlib
import json
import subprocess
import sys
from pathlib import Path
import requests
from google.cloud import storage
from google.oauth2.credentials import Credentials
from google.api_core.exceptions import PreconditionFailed
from evaluator.store import archive, generation, load, once, write

PROJECT="tracker-807d7";NAME=PROJECT+"-engine-study"
DATABASE="https://tracker-807d7-default-rtdb.firebaseio.com"
OWNER="rDKLG3YGY5Mc6DfWwGnifsi9uQm2"

def token():
    return subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()

def db(path,shallow=False):
    r=requests.get(DATABASE+"/"+path+".json",headers={"Authorization":"Bearer "+token()},
                   params={"shallow":"true"} if shallow else {},timeout=60)
    r.raise_for_status();return r.json()

def verified_json(bucket,path,value):
    actual=once(bucket,path,value)
    if actual!=value or load(bucket,path)!=value:raise RuntimeError("Recovery verification failed: "+path)

def snapshot(live,backup,prefix,local):
    manifest={}
    for item in live.list_blobs():
        if item.name=="config/evaluation-lease.json":continue
        target="objects/"+hashlib.sha256((item.name+"#"+str(item.generation)).encode()).hexdigest()
        copy=backup.get_blob(target)
        if not copy:
            try:live.copy_blob(item,backup,target,source_generation=int(item.generation),if_generation_match=0)
            except PreconditionFailed:pass
            copy=backup.get_blob(target)
        if not copy or copy.crc32c!=item.crc32c or copy.size!=item.size:raise RuntimeError("Backup object mismatch")
        manifest[item.name]={"blob":target,"crc32c":item.crc32c,"generation":item.generation}
    if "config/holdout-start" not in manifest:raise RuntimeError("Missing existing holdout. Inspect deployment before proceeding.")
    verified_json(backup,prefix+"/objects.json",manifest)
    rules=db(".settings/rules");verified_json(backup,prefix+"/database-rules.json",rules)
    Path(local,"database.rules.json").write_text(json.dumps(rules))
    accounts=db("users",True) or {}
    for account in ["optionsTracker",*["users/"+uid+"/optionsTracker" for uid in accounts]]:
        queue=db(account+"/researchSharing/queue")
        if queue:verified_json(backup,prefix+"/queues/"+hashlib.sha256(account.encode()).hexdigest()+".json",{"path":account,"queue":queue})
    print("Verified study objects, private queue backup and original database rules.",len(manifest),"objects")

def bootstrap(live,backup):
    # Leave legacy observations and score objects at their original paths.
    if not load(live,"config/legacy-index-ready.json"):
        for obj in live.list_blobs(prefix="observations/"):
            key=obj.name.removeprefix("observations/")
            record=json.loads(obj.download_as_bytes(if_generation_match=obj.generation))
            if record.get("reportAt") is None:
                stamp=record["capturedAt"]
                # Make the same canonical zone fingerprint as the Node collector.
                req={"ticker":record["ticker"],"research":record["research"],"stamp":stamp}
                code="const d=JSON.parse(process.argv[1]);process.stdout.write(require('./collector/contributions').legacyPath(d.ticker,d.research,d.stamp)+d.stamp)"
                path=subprocess.check_output(["node","-e",code,json.dumps(req,separators=(",",":"))],text=True)
                once(live,path,{"indexed":True})
            once(live,"research-pending/"+key,{"key":key})
        once(live,"config/legacy-index-ready.json",{"ready":True})
    state=load(live,"engine/state.json")
    if not state:
        if load(live,"config/continuous-initialized.json"):raise RuntimeError("Recover missing active pointer before deployment")
        release=load(live,"releases/confirmed-retest-v1.json")
        if release and release.get("policy")!="confirmed-retest-v1":raise RuntimeError("Unknown legacy policy")
        name="confirmed-retest-v1" if release else "distance-v1"
        p=json.loads(subprocess.check_output(["node","-e","console.log(JSON.stringify(require('./collector/policies').normalize(process.argv[1])))",name]))
        state={"revision":"legacy-"+name,"sequence":0,"publications":int(bool(release)),"policy":p,
               "lastApproved":release.get("publishedAt") if release else None,"previous":None}
        state=once(live,"engine/state.json",state)
    archive(live,backup,"engine/history/"+state["revision"]+".json",state)
    old,g=generation(backup,"committed/state.json")
    if not old or old.get("sequence",-1)<state["sequence"]:write(backup,"committed/state.json",state,g)
    if load(backup,"committed/state.json")!=state:raise RuntimeError("Committed recovery pointer differs")
    once(live,"config/continuous-initialized.json",{"schema":1})

def recover_missing(live,backup,snapshot_prefix=None):
    # Explicit disaster recovery can only fill absent objects. A conflicting active pointer must be reviewed by the owner.
    state=load(backup,"committed/state.json")
    if not state:raise RuntimeError("No committed backup pointer")
    if snapshot_prefix:
        manifest=load(backup,snapshot_prefix+"/objects.json")
        if not manifest:raise RuntimeError("Snapshot manifest unavailable")
        for key,meta in manifest.items():
            # Active configuration is always restored from the latest committed pointer.
            if key.startswith(("config/evaluation-lease","engine/state","cycles/","research-counts/","config/research-queue")):continue
            if live.get_blob(key):continue
            obj=backup.get_blob(meta["blob"])
            if not obj or obj.crc32c!=meta["crc32c"]:raise RuntimeError("Damaged snapshot")
            backup.copy_blob(obj,live,key,source_generation=int(obj.generation),if_generation_match=0)
    for prefix in ("observations/","scores/","engine/history/","cycles/"):
        for b in backup.list_blobs(prefix=prefix):
            if not live.get_blob(b.name):
                backup.copy_blob(b,live,b.name,source_generation=int(b.generation),if_generation_match=0)
    checkpoints=sorted(b.name for b in backup.list_blobs(prefix="runtime/"))
    for key in reversed(checkpoints):
        data=load(backup,key)
        if data["revision"]==state["revision"]:
            for path,value in data["pointers"].items():
                if value is not None:once(live,path,value)
            break
    if load(live,"engine/history/"+state["revision"]+".json")!=state:raise RuntimeError("Missing verified release record")
    if once(live,"engine/state.json",state)!=state:raise RuntimeError("Live pointer differs. Use owner rollback for an intentional version change.")

if __name__=="__main__":
    client=storage.Client(project=PROJECT,credentials=Credentials(token()))
    live=client.bucket(NAME);backup=client.bucket(NAME+"-recovery")
    if sys.argv[1]=="snapshot":snapshot(live,backup,sys.argv[2],sys.argv[3])
    elif sys.argv[1]=="bootstrap":bootstrap(live,backup)
    elif sys.argv[1]=="restore-missing":recover_missing(live,backup,sys.argv[2] if len(sys.argv)>2 else None)
    else:raise ValueError("Unknown operation")
