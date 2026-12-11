#!/usr/bin/env bash
# Guarded owner-approved release of the evidence sidecar + owner reporting API.
# No market API, active policy, DB rules, IAM or scheduler configuration changes.
set -Eeuo pipefail
umask 077
cd "$(dirname "$0")/.."
base=6d0d237d117bc505bd1ede67cf7b3a2acb8e624d
project=tracker-807d7
region=us-central1
job=dp-level-evaluator
schedule=dp-level-evaluator-daily
bucket="$project-engine-study"
commit=$(git rev-parse HEAD)
stage=$(mktemp -d "$HOME/dp-evidence-release.XXXXXX")
echo "Private rollback checkpoint: $stage"
check_main(){ test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$base"; }
git diff --quiet && git diff --cached --quiet
git merge-base --is-ancestor "$base" "$commit"
check_main
git diff --check "$base" "$commit"
git diff --name-only "$base" "$commit" | while IFS= read -r f; do
 case "$f" in
 calibration/EVIDENCE-V2.md|calibration/collector/evidence-v2.cjs|calibration/collector/evidence-replay.cjs|calibration/collector/performance-service.js|calibration/collector/test-evidence-v2.js|calibration/collector/test-performance.js|calibration/collector/test-quant-layer.js|calibration/evaluator/Dockerfile.evidence-v2|calibration/evaluator/continuous.py|calibration/evaluator/evidence_v2.py|calibration/evaluator/job.py|calibration/evaluator/test_evidence_v2.py|calibration/evaluator/test_continuous.py|calibration/evaluator/trial_budget.py|calibration/preflight-evidence-v2.sh|calibration/deploy-evidence-v2.sh|engine-performance-refactor.js|index.html) ;;
 *) echo "Unexpected changed file: $f"; exit 1;;
 esac
done
test "$(git hash-object v9-engine.js)" = 8b7d701991de17eb0adc3371bd5dc988fdabbcbe
test "$(git hash-object v9-engine-refactor.js)" = edfb8af681e060509169250bdb1f7025da59d022
test "$(git hash-object assets/js/market-intelligence.js)" = d110f2ea3312f14f282eaea7d1b89f231ff5187d
test "$(git hash-object quant-layer.js)" = 339f560190a522d597537a2719cc080566469563
test "$(cat v9-engine.js calibration/collector/policies.js calibration/evaluator/replay.cjs calibration/evaluator/validation.py | sha256sum | cut -d' ' -f1)" = "$(node -p "require('./calibration/collector/contract.json').digest")"
node engine-src/build.cjs --check
gcloud auth print-access-token >/dev/null
if command -v gh >/dev/null && gh auth status --hostname github.com >/dev/null 2>&1; then gh auth setup-git --hostname github.com; fi
git push --dry-run origin HEAD:main
python3 -m venv "$stage/venv"
source "$stage/venv/bin/activate"
python -m pip -q install -r calibration/evaluator/requirements.txt
npm ci --prefix calibration/collector --omit=dev --no-audit --no-fund
node --test calibration/collector/test*.js
(cd calibration/evaluator && python -m unittest discover -v)
# Stage only the reviewed files. The old replay and engine remain frozen.
mkdir -p "$stage/evaluator/research/assets/js" "$stage/evaluator/research/calibration/collector" "$stage/collector"
cp calibration/evaluator/{worker,scoring,continuous,job,store,validation,research_queue,performance,performance_learning,evidence_v2,trial_budget}.py calibration/evaluator/{replay.cjs,requirements.txt} v9-engine.js calibration/collector/{policies.js,contract.json} "$stage/evaluator/"
cp calibration/evaluator/Dockerfile.evidence-v2 "$stage/evaluator/Dockerfile"
cp v9-engine-refactor.js quant-layer.js "$stage/evaluator/research/"
cp assets/js/market-intelligence.js "$stage/evaluator/research/assets/js/"
cp calibration/collector/{policies.js,evidence-v2.cjs,evidence-replay.cjs} "$stage/evaluator/research/calibration/collector/"
printf '{"mode":"contract"}' | node "$stage/evaluator/research/calibration/collector/evidence-replay.cjs"; echo
cp calibration/collector/{index,contributions,policies,registry,schema,service,performance-service}.js calibration/collector/{contract.json,package.json,package-lock.json} "$stage/collector/"
# Snapshot current API source, job configuration and original image before mutations.
gcloud functions describe engineProgress --gen2 --project="$project" --region="$region" --format=json > "$stage/api-before.json"
gcloud run jobs describe "$job" --project="$project" --region="$region" --format=json > "$stage/job-before.json"
gcloud scheduler jobs describe "$schedule" --project="$project" --location="$region" --format=json > "$stage/scheduler-before.json"
python - "$stage" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
f=json.loads((p/"api-before.json").read_text())
assert f.get("state")=="ACTIVE" and f["buildConfig"]["runtime"]=="nodejs22","Unexpected API state/runtime"
s=f["buildConfig"].get("sourceProvenance",{}).get("resolvedStorageSource") or f["buildConfig"]["source"]["storageSource"]
assert s.get("generation"),"API source is not generation pinned"
(p/"api-source").write_text("gs://"+s["bucket"]+"/"+s["object"]+"#"+str(s["generation"]))
j=json.loads((p/"job-before.json").read_text())
c=j["spec"]["template"]["spec"]["template"]["spec"]["containers"]
assert len(c)==1 and any(x.get("type")=="Ready" and x.get("status")=="True" for x in j["status"]["conditions"])
assert not any(x["name"]=="PERFORMANCE_LEARNING_MODE" and x.get("value")=="guided" for x in c[0].get("env",[]))
(p/"old-image").write_text(c[0]["image"])
assert json.loads((p/"scheduler-before.json").read_text())["state"]=="ENABLED"
PY
gcloud storage cp "$(cat "$stage/api-source")" "$stage/api-before.zip" --quiet
mkdir "$stage/api-rollback"
unzip -q "$stage/api-before.zip" -d "$stage/api-rollback"
# Refuse to overwrite any unpublished server changes.
python - "$stage" "$base" <<'PY'
import json,subprocess,sys,zipfile
from pathlib import Path
p=Path(sys.argv[1]);base=sys.argv[2]
with zipfile.ZipFile(p/"api-before.zip") as z:
    files={n.rstrip("/") for n in z.namelist() if not n.endswith("/")}
    wanted={f.name for f in (p/"collector").iterdir()}
    for name in wanted:
        assert name in files,"Deployed API source missing "+name
        expected=subprocess.check_output(["git","show",base+":calibration/collector/"+name])
        assert z.read(name).replace(b"\r\n",b"\n")==expected.replace(b"\r\n",b"\n"),"Unpublished API source difference: "+name
print("Deployed API source matches reviewed base.")
# The old archive is retained locally as the exact rollback source.
PY
# Preserve existing deployed helper/config files, changing only the reviewed API module.
cp -a "$stage/api-rollback/." "$stage/collector/"
cp calibration/collector/performance-service.js "$stage/collector/performance-service.js"
# Confirm the live market proxy's own history filtering, independently of the
# browser gate. No market-proxy code is changed in this release.
gcloud functions describe dpCapitalV1Api --gen2 --project="$project" --region="$region" --format=json > "$stage/market-before.json"
python - "$stage" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1]);b=json.loads((p/"market-before.json").read_text())["buildConfig"]
s=b.get("sourceProvenance",{}).get("resolvedStorageSource") or b["source"]["storageSource"]
assert s.get("generation")
(p/"market-source").write_text("gs://"+s["bucket"]+"/"+s["object"]+"#"+str(s["generation"]))
PY
gcloud storage cp "$(cat "$stage/market-source")" "$stage/market-before.zip" --quiet
python - "$stage" <<'PY'
import ast,sys,zipfile
from pathlib import Path
p=Path(sys.argv[1])
with zipfile.ZipFile(p/"market-before.zip") as z:
    files=[n for n in z.namelist() if n.rsplit("/",1)[-1]=="market.py"]
    assert len(files)==1
    src=z.read(files[0]).decode()
tree=ast.parse(src)
fn=next(x for x in tree.body if isinstance(x,ast.FunctionDef) and x.name=="fetch_market")
body=ast.get_source_segment(src,fn)
assert "'adjustment':'split'" in body and "dt.datetime.combine(today,dt.time(),ZoneInfo('America/New_York'))" in body
assert "valid_bars(rows,today)" in body
# valid_bars may be imported from another unit; identify its actual definition.
with zipfile.ZipFile(p/"market-before.zip") as z:
    matches=[]
    for name in z.namelist():
        if not name.endswith(".py"):continue
        t=z.read(name).decode()
        for n in ast.parse(t).body:
            if isinstance(n,ast.FunctionDef) and n.name=="valid_bars":matches.append(ast.get_source_segment(t,n))
assert len(matches)==1,"Could not verify unique daily history validator"
v=matches[0]
print("Live market proxy requests split-adjusted history ending at ET midnight.")
print("Daily validator:",v)
# Require an explicit comparison with the session date. Review output if not found.
t=ast.parse(v)
assert any(isinstance(n,ast.Compare) and any(isinstance(a,ast.Name) and a.id=="today" for a in [n.left,*n.comparators]) for n in ast.walk(t)),"Daily validator cutoff needs review"
PY
old=$(cat "$stage/old-image")
[[ "$old" == *-docker.pkg.dev/* ]]
repo="${old%@*}"; repo="${repo%:*}"
if [[ "$old" == *@sha256:* ]]; then previous="$old"; else
 digest=$(gcloud artifacts docker images describe "$old" --project="$project" --format="value(image_summary.digest)")
 [[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]
 previous="$repo@$digest"
fi
printf '%s\n' "$previous" > "$stage/previous-image"
tag="$repo:evidence-v2-${commit:0:12}-$(date +%s)"
gcloud builds submit "$stage/evaluator" --project="$project" --tag="$tag" --quiet
digest=$(gcloud artifacts docker images describe "$tag" --project="$project" --format="value(image_summary.digest)")
[[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]
image="$repo@$digest"
printf '%s\n' "$image" > "$stage/new-image"
check_main
# Avoid issuing new trial claims during an in-flight release or rollback.
# Pause only for the short mutation window, then restore the original state.
paused=0; api_attempted=0; job_attempted=0; published=0
rollback(){
 result=$?;trap - EXIT
 if ((result!=0 && published==0)); then
  set +e
  if ((job_attempted)); then
   live=$(gcloud run jobs describe "$job" --project="$project" --region="$region" --format=json | python -c 'import json,sys;print(json.load(sys.stdin)["spec"]["template"]["spec"]["template"]["spec"]["containers"][0]["image"])')
   if [[ "$live" == "$image" ]]; then
    gcloud run jobs update "$job" --project="$project" --region="$region" --image="$previous" --quiet || echo "Job rollback requires manual review: $stage"
   elif [[ "$live" != "$old" && "$live" != "$previous" ]]; then echo "Job changed concurrently: $stage"; fi
  fi
  if ((api_attempted)); then
   gcloud functions deploy engineProgress --gen2 --project="$project" --region="$region" --source="$stage/api-rollback" --quiet || echo "API rollback requires manual review: $stage"
  fi
 fi
 if ((paused)); then
  gcloud scheduler jobs resume "$schedule" --project="$project" --location="$region" --quiet || { echo "Scheduler resume requires manual review: $stage";result=2; }
 fi
 exit "$result"
}
trap rollback EXIT
paused=1
gcloud scheduler jobs pause "$schedule" --project="$project" --location="$region" --quiet
gcloud run jobs executions list --job="$job" --project="$project" --region="$region" --format=json > "$stage/executions.json"
python - "$stage" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
assert all(x.get("status",{}).get("completionTime") for x in json.loads((p/"executions.json").read_text())),"Evaluator running; retry after completion"
PY
# Owner-only migration. Mirror the inventory of already spent legacy slots
# using the existing cycles/ permissions. Never rewrite existing trial records.
PYTHONPATH=calibration/evaluator python - "$bucket" <<'PY'
import json,subprocess,sys
from google.cloud import storage
from google.oauth2.credentials import Credentials
from store import archive,load
from trial_budget import legacy_inventory,LEDGER,PROTOCOL
client=storage.Client(project="tracker-807d7",credentials=Credentials(subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()))
live=client.bucket(sys.argv[1]);backup=client.bucket(sys.argv[1]+"-recovery")
value={"protocol":PROTOCOL,"slots":legacy_inventory(live,backup)}
old,copy=load(live,LEDGER),load(backup,LEDGER)
assert old is None or old==value,"Existing alpha inventory differs"
assert copy is None or copy==value,"Recovery alpha inventory differs"
assert archive(live,backup,LEDGER,value)==value
print("Legacy alpha inventory sealed:",len(value["slots"]),"existing trial receipts.")
PY
check_main
# Deploy only the existing authenticated owner API, not other functions.
api_attempted=1
gcloud functions deploy engineProgress --gen2 --project="$project" --region="$region" --source="$stage/collector" --quiet
gcloud functions describe engineProgress --gen2 --project="$project" --region="$region" --format=json > "$stage/api-after.json"
python - "$stage" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1]);a,b=[json.loads((p/f"api-{s}.json").read_text()) for s in ("before","after")]
assert b["state"]=="ACTIVE"
for k in ("runtime","entryPoint","serviceAccount","environmentVariables","workerPool","dockerRepository"):
    assert a["buildConfig"].get(k)==b["buildConfig"].get(k),"API build configuration changed: "+k
for k in ("serviceAccountEmail","environmentVariables","secretEnvironmentVariables","secretVolumes","timeoutSeconds","availableMemory","availableCpu","minInstanceCount","maxInstanceCount","maxInstanceRequestConcurrency","ingressSettings","vpcConnector","vpcConnectorEgressSettings"):
    assert a["serviceConfig"].get(k)==b["serviceConfig"].get(k),"API service configuration changed: "+k
PY
for path in policy performance; do
 test "$(curl -sS --max-time 20 -o /dev/null -w "%{http_code}" "https://us-central1-tracker-807d7.cloudfunctions.net/engineProgress/$path")" = 401
done
current=$(gcloud run jobs describe "$job" --project="$project" --region="$region" --format=json | python -c 'import json,sys;print(json.load(sys.stdin)["spec"]["template"]["spec"]["template"]["spec"]["containers"][0]["image"])')
test "$current" = "$old"
job_attempted=1
gcloud run jobs update "$job" --project="$project" --region="$region" --image="$image" --quiet
gcloud run jobs describe "$job" --project="$project" --region="$region" --format=json > "$stage/job-after.json"
python - "$stage" <<'PY'
import copy,json,sys
from pathlib import Path
p=Path(sys.argv[1]);a,b=[json.loads((p/f"job-{s}.json").read_text()) for s in ("before","after")]
assert any(x.get("type")=="Ready" and x.get("status")=="True" for x in b["status"]["conditions"])
assert b["spec"]["template"]["spec"]["template"]["spec"]["containers"][0]["image"]==(p/"new-image").read_text().strip()
def protected(j):
    s=copy.deepcopy(j["spec"]["template"]["spec"]);t=s["template"];t.pop("metadata",None)
    for c in t["spec"]["containers"]:c.pop("image",None)
    return s
assert protected(a)==protected(b),"Job configuration changed"
PY
check_main
git push origin HEAD:main
published=1
gcloud scheduler jobs resume "$schedule" --project="$project" --location="$region" --quiet
paused=0
test "$(gcloud scheduler jobs describe "$schedule" --project="$project" --location="$region" --format='value(state)')" = ENABLED
echo "SUCCESS: evaluator and owner API released; commit $commit"
echo "Previous immutable image: $previous"
echo "Rollback source archive kept at $stage/api-before.zip"
echo "No manual evaluator execution; independent evidence will be collected on the normal schedule."
for n in $(seq 1 12); do
 if curl -fsS --max-time 15 "https://dewey999.github.io/dp-capital/?evidence=$commit-$n" -o "$stage/pages.html" && grep -Fq 'engine-performance-refactor.js?v=2-evidence' "$stage/pages.html";then
  echo "GitHub Pages frontend publication verified."
  exit 0
 fi
 sleep 5
done
echo "Backend and GitHub push succeeded; Pages publication not yet verified."
