#!/usr/bin/env bash
# Run in authenticated Cloud Shell from the reviewed Git commit.
set -Eeuo pipefail
cd "$(dirname "$0")"
project=tracker-807d7
region=us-central1
bucket="$project-engine-study"
recovery="$bucket-recovery"
job=dp-level-evaluator
schedule=dp-level-evaluator-daily
if [[ -f ../RELEASE_COMMIT ]]; then
  read -r release < ../RELEASE_COMMIT
  [[ "$release" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid release identifier"; exit 1; }
else
  release=$(git rev-parse HEAD)
fi
stage=$(mktemp -d)
stamp=$(date -u +%Y%m%dT%H%M%SZ)
prefix="snapshots/$stamp-${release:0:12}"
export CLOUDSDK_CORE_PROJECT="$project"
functions=(collectAccountLevels collectOwnerLevels engineProgress)
changed=()
job_changed=0
paused=0
rollback(){
  local result=$?
  trap - EXIT
  if ((result)); then
    set +e
    if ((job_changed)); then
      gcloud run jobs replace "$stage/job.yaml" --region="$region" --project="$project" || result=2
    fi
    for name in "${changed[@]}"; do
      gcloud functions deploy "$name" --gen2 --region="$region" --project="$project" \
        --source="gs://$recovery/$prefix/functions/$name.zip" --quiet || result=2
    done
  fi
  if ((paused)); then gcloud scheduler jobs resume "$schedule" --location="$region" --project="$project" || result=2; fi
  if ((result)); then echo "Deployment stopped. Verified snapshot (if preflight completed): gs://$recovery/$prefix"; fi
  rm -rf "$stage"
  exit "$result"
}
trap rollback EXIT
umask 077
gcloud auth print-access-token >/dev/null
gcloud storage buckets describe "gs://$bucket" >/dev/null
gcloud run jobs describe "$job" --region="$region" --format=export > "$stage/job.yaml"
gcloud scheduler jobs describe "$schedule" --location="$region" --format=json > "$stage/scheduler.json"
# A distinct private recovery bucket is the only resource created before the snapshot.
if ! gcloud storage buckets describe "gs://$recovery" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://$recovery" --location="$region" --uniform-bucket-level-access --public-access-prevention
fi
python3 -m venv "$stage/python"
"$stage/python/bin/pip" -q install 'google-cloud-storage>=2.18,<4' 'requests>=2.32,<3'
py="$stage/python/bin/python"
"$py" - "$bucket" "$recovery" <<'PY'
import subprocess,sys
from google.cloud import storage
from google.oauth2.credentials import Credentials
token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
c=storage.Client(project="tracker-807d7",credentials=Credentials(token))
for name in sys.argv[1:]:
 b=c.get_bucket(name)
 if b.iam_configuration.public_access_prevention!="enforced" or any(
    member in ("allUsers","allAuthenticatedUsers") for binding in b.get_iam_policy(requested_policy_version=3).bindings for member in binding["members"]):
  raise SystemExit("Study and recovery buckets must be private")
PY
"$py" recovery.py snapshot "$prefix" "$stage"
gcloud storage buckets get-iam-policy "gs://$bucket" --format=json > "$stage/study-iam.json"
gcloud storage buckets describe "gs://$bucket" --format=json > "$stage/study-bucket.json"
gcloud storage cp "$stage/study-iam.json" "$stage/study-bucket.json" "gs://$recovery/$prefix/services/" >/dev/null
gcloud functions describe dpCapitalV1Api --gen2 --region="$region" --format="table(name,state,buildConfig.runtime)"
for name in "${functions[@]}"; do
  gcloud functions describe "$name" --gen2 --region="$region" --format=json > "$stage/$name.json"
  if [[ $name != dpCapitalV1Api ]]; then
    source_uri=$("$py" - "$stage/$name.json" <<'PY'
import json,sys
d=json.load(open(sys.argv[1]))["buildConfig"]
s=(d.get("sourceProvenance",{}).get("resolvedStorageSource") or d["source"]["storageSource"])
print("gs://"+s["bucket"]+"/"+s["object"]+("#"+str(s["generation"]) if s.get("generation") else ""))
PY
)
    gcloud storage cp "$source_uri" "gs://$recovery/$prefix/functions/$name.zip"
    gcloud storage cp "gs://$recovery/$prefix/functions/$name.zip" "$stage/verify.zip"
    unzip -tq "$stage/verify.zip" >/dev/null
  fi
  gcloud storage cp "$stage/$name.json" "gs://$recovery/$prefix/services/$name.json" >/dev/null
done
gcloud storage cp "$stage/job.yaml" "$stage/scheduler.json" "gs://$recovery/$prefix/services/" >/dev/null
cutoff=$(gcloud storage cat "gs://$bucket/config/holdout-start")
"$py" - "$cutoff" <<'PY'
from datetime import date
import sys
assert date.fromisoformat(sys.argv[1]).isoformat()==sys.argv[1]
PY
# Execute real, exported rules locally without writing test records to the live database.
cat > "$stage/firebase.json" <<'JSON'
{"database":{"rules":"database.rules.json"},"emulators":{"database":{"host":"127.0.0.1","port":9000},"ui":{"enabled":false}}}
JSON
cp check-rules.cjs "$stage/"
(cd "$stage" && npx --yes firebase-tools@14.27.0 emulators:exec --config firebase.json --project "$project" --only database "node check-rules.cjs")
if [[ $("$py" -c 'import json,sys;print(json.load(open(sys.argv[1]))["state"])' "$stage/scheduler.json") == ENABLED ]]; then
  gcloud scheduler jobs pause "$schedule" --location="$region"; paused=1
fi
if gcloud run jobs executions list --job="$job" --region="$region" --format=json | "$py" -c 'import json,sys;sys.exit(0 if any(not x.get("status",{}).get("completionTime") for x in json.load(sys.stdin)) else 1)'; then
  echo "An evaluation is still running. Retry this same command after it finishes."; exit 1
fi
record_condition=""
for path in cycles observations scores engine/history committed runtime; do
  record_condition+="${record_condition:+ || }resource.name.startsWith('projects/_/buckets/$recovery/objects/$path/')"
done
for role in roles/storage.objectViewer roles/storage.objectCreator; do
  for actor in $(for n in "${functions[@]}"; do "$py" -c 'import json,sys;print(json.load(open(sys.argv[1]))["serviceConfig"]["serviceAccountEmail"])' "$stage/$n.json"; done | sort -u) "dp-level-evaluator@$project.iam.gserviceaccount.com"; do
    gcloud storage buckets add-iam-policy-binding "gs://$recovery" --member="serviceAccount:$actor" --role="$role" \
      --condition="title=StudyRecords,expression=$record_condition" >/dev/null
  done
done
actor=$("$py" -c 'import json,sys;print(json.load(open(sys.argv[1]))["serviceConfig"]["serviceAccountEmail"])' "$stage/engineProgress.json")
gcloud storage buckets add-iam-policy-binding "gs://$recovery" --member="serviceAccount:$actor" --role=roles/storage.objectUser \
 --condition="title=CommitPointer,expression=resource.name.endsWith('/objects/committed/state.json')" >/dev/null
# Restrict the existing evaluator to evidence writes. It cannot activate a release.
evaluator="dp-level-evaluator@$project.iam.gserviceaccount.com"
member="serviceAccount:$evaluator"
gcloud storage buckets add-iam-policy-binding "gs://$bucket" --member="$member" --role=roles/storage.objectViewer >/dev/null
eval_condition=""
for path in cycles/ scores/ reports/ owner/ research-pending/ research-counts/ config/evaluation-lease.json config/research-queue-cursor.json config/research-counts.json config/study-symbols.json; do
  eval_condition+="${eval_condition:+ || }resource.name.startsWith('projects/_/buckets/$bucket/objects/$path')"
done
gcloud storage buckets add-iam-policy-binding "gs://$bucket" --member="$member" --role=roles/storage.objectUser \
  --condition="title=EvidenceWrites,expression=$eval_condition" >/dev/null
if gcloud storage buckets get-iam-policy "gs://$bucket" --format=json | "$py" -c 'import json,sys;sys.exit(0 if any(x["role"]=="roles/storage.objectAdmin" and "condition" not in x and sys.argv[1] in x["members"] for x in json.load(sys.stdin)["bindings"]) else 1)' "$member"; then
  gcloud storage buckets remove-iam-policy-binding "gs://$bucket" --role=roles/storage.objectAdmin --member="$member" --condition=None >/dev/null
fi
gcloud storage buckets update "gs://$bucket" --versioning >/dev/null
gcloud storage buckets update "gs://$recovery" --versioning >/dev/null
# Preserve all existing live bucket lifecycle rules. Add expiry only for superseded generations.
"$py" - "$bucket" "$recovery" <<'PY'
import subprocess,sys
from google.cloud import storage
from google.oauth2.credentials import Credentials
c=storage.Client(project="tracker-807d7",credentials=Credentials(subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()))
for name in sys.argv[1:]:
 b=c.get_bucket(name)
 if not any(r.get("action",{}).get("type")=="Delete" and r["condition"].get("daysSinceNoncurrentTime")==30 for r in b.lifecycle_rules):
  b.add_lifecycle_delete_rule(days_since_noncurrent_time=30,is_live=False);b.patch(if_metageneration_match=b.metageneration)
PY
npm ci --prefix collector --omit=dev --no-audit --no-fund
# Stage sources separately. Local dependencies and configuration are excluded from the upload.
mkdir "$stage/collector" "$stage/evaluator"
contract=$(cat ../v9-engine.js collector/policies.js evaluator/replay.cjs evaluator/validation.py | sha256sum | cut -d' ' -f1)
test "$contract" = "$(node -p "require('./collector/contract.json').digest")"
cp collector/contract.json "$stage/collector/contract.json"
cp "$stage/collector/contract.json" "$stage/evaluator/contract.json"
cp collector/{index,contributions,policies,registry,schema,service}.js collector/package*.json "$stage/collector/"
cp evaluator/{worker,scoring,continuous,job,store,validation,research_queue}.py evaluator/replay.cjs evaluator/Dockerfile evaluator/requirements.txt ../v9-engine.js collector/policies.js "$stage/evaluator/"
# Install the new collector before indexing so that rolling old-client writes are covered.
for name in engineProgress collectAccountLevels collectOwnerLevels; do
  changed+=("$name")
  gcloud functions deploy "$name" --gen2 --region="$region" --project="$project" --source="$stage/collector" --quiet
done
# Allow previous invocations to finish before closing the legacy index and capturing the active release.
drain=$("$py" - "$stage" <<'PYD'
import glob,json,sys
print(max(json.load(open(p)).get("serviceConfig",{}).get("timeoutSeconds",60) for p in glob.glob(sys.argv[1]+"/*.json") if any(n in p for n in ("engineProgress","collectAccountLevels","collectOwnerLevels")))+2)
PYD
)
sleep "$drain"
"$py" recovery.py bootstrap
# Bind this binary and the publication service to the same validated formula implementation.
job_changed=1
gcloud run jobs deploy "$job" --region="$region" --project="$project" --source="$stage/evaluator" \
  --update-env-vars="STUDY_BUCKET=$bucket,HOLDOUT_START=$cutoff" --command=python --args=job.py
gcloud run jobs execute "$job" --region="$region" --project="$project" --wait
test "$(curl -sS -D "$stage/response-headers" -o /dev/null -w '%{http_code}' https://us-central1-tracker-807d7.cloudfunctions.net/engineProgress/policy)" = 401
grep -iq '^x-dp-study-protocol: 2' "$stage/response-headers"
gcloud storage cat "gs://$bucket/owner/research.json" | "$py" -c 'from datetime import datetime,timezone;import json,sys;age=(datetime.now(timezone.utc)-datetime.fromisoformat(json.load(sys.stdin)["evaluatedAt"])).total_seconds();assert 0<=age<3600'
gcloud storage cat "gs://$bucket/engine/state.json" | "$py" -c 'import json,sys;s=json.load(sys.stdin);print("Verified active engine:",s["policy"]["id"],"revision:",s["revision"])'
gcloud storage cat "gs://$bucket/config/holdout-start" | grep -Fxq "$cutoff"
if [[ $("$py" -c 'import json,sys;print(json.load(open(sys.argv[1]))["state"])' "$stage/scheduler.json") != ENABLED ]]; then
  gcloud scheduler jobs resume "$schedule" --location="$region"
fi
echo "Deployment verified. Recovery snapshot: gs://$recovery/$prefix"
