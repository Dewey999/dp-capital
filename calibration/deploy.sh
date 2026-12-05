#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
project=tracker-807d7
region=us-central1
bucket="$project-engine-study"
gcloud services enable cloudfunctions.googleapis.com eventarc.googleapis.com cloudscheduler.googleapis.com run.googleapis.com cloudbuild.googleapis.com secretmanager.googleapis.com artifactregistry.googleapis.com --project="$project"
number=$(gcloud projects describe "$project" --format='value(projectNumber)')
evaluator="dp-level-evaluator@$project.iam.gserviceaccount.com"
runtime="$number-compute@developer.gserviceaccount.com"
if ! gcloud storage buckets describe "gs://$bucket" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://$bucket" --project="$project" --location="$region" --uniform-bucket-level-access --public-access-prevention
fi
if ! gcloud iam service-accounts describe "$evaluator" --project="$project" >/dev/null 2>&1; then
  gcloud iam service-accounts create dp-level-evaluator --project="$project"
fi
for actor in "$runtime" "$evaluator"; do
  gcloud storage buckets add-iam-policy-binding "gs://$bucket" --member="serviceAccount:$actor" --role=roles/storage.objectAdmin >/dev/null
done
for secret in dp-study-alpaca-id dp-study-alpaca-secret; do
  if ! gcloud secrets describe "$secret" --project="$project" >/dev/null 2>&1; then
    gcloud secrets create "$secret" --replication-policy=automatic --project="$project"
  fi
  if ! gcloud secrets versions describe latest --secret="$secret" --project="$project" >/dev/null 2>&1; then
    read -rsp "Enter your Alpaca paper $secret (hidden): " value
    echo
    test -n "$value"
    printf %s "$value" | gcloud secrets versions add "$secret" --data-file=- --project="$project"
    unset value
  fi
  gcloud secrets add-iam-policy-binding "$secret" --project="$project" --member="serviceAccount:$evaluator" --role=roles/secretmanager.secretAccessor >/dev/null
done
printf 'STUDY_BUCKET=%s\n' "$bucket" > "collector/.env.$project"
npm ci --prefix collector --omit=dev --no-audit
npx --yes firebase-tools deploy --config firebase.json --only functions:level-study --project "$project" --non-interactive
# Preserve the predeclared evaluation split when the deployment is rerun.
if ! gcloud storage cat "gs://$bucket/config/holdout-start" > /dev/null 2>&1; then
  date -u -d '+30 days' +%F | gcloud storage cp --if-generation-match=0 - "gs://$bucket/config/holdout-start"
fi
cutoff=$(gcloud storage cat "gs://$bucket/config/holdout-start")
gcloud run jobs deploy dp-level-evaluator --project="$project" --region="$region" --source=evaluator --tasks=1 --parallelism=1 --task-timeout=3600s --service-account="$evaluator" --set-env-vars="STUDY_BUCKET=$bucket,HOLDOUT_START=$cutoff" --set-secrets="ALPACA_KEY_ID=dp-study-alpaca-id:latest,ALPACA_SECRET_KEY=dp-study-alpaca-secret:latest"
gcloud run jobs add-iam-policy-binding dp-level-evaluator --project="$project" --region="$region" --member="serviceAccount:$evaluator" --role=roles/run.invoker >/dev/null
action=create
if gcloud scheduler jobs describe dp-level-evaluator-daily --location="$region" --project="$project" >/dev/null 2>&1; then action=update; fi
gcloud scheduler jobs "$action" http dp-level-evaluator-daily --project="$project" --location="$region" --schedule='15 6 * * *' --time-zone=America/New_York --http-method=POST --uri="https://run.googleapis.com/v2/projects/$project/locations/$region/jobs/dp-level-evaluator:run" --oauth-service-account-email="$evaluator"
gcloud run jobs execute dp-level-evaluator --project="$project" --region="$region" --wait
