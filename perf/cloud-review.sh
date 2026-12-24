#!/usr/bin/env bash
# Run inside the extracted candidate tree. No deploy, account selection or IAM changes.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
source_file=integrations/fundamental/sec_reliability.py
echo "0a95d12f88494abbdf794edf51150b9c2825295cddb796e3977287ed93de1f93  $source_file" | sha256sum -c -
case ${1:-local} in
local)
  work=$(mktemp -d)
  cp "$source_file" "$work/sec_reliability.py"
  python3 perf/backend.py
  patch -s -p1 -d "$work" <perf/cache.patch
  python3 -m py_compile "$work/sec_reliability.py"
  patch -s -R -p1 -d "$work" <perf/cache.patch
  cmp "$source_file" "$work/sec_reliability.py"
  echo 'Local cache exercise and reverse-patch verification passed'
  ;;
inspect)
  # Metadata fields only. Never print environment variables, resource URIs or credentials.
  project=${2:?Pass project as the second argument}
  region=${3:-us-central1}
  [[ $project =~ ^[a-z][a-z0-9-]+$ && $region =~ ^[a-z]+-[a-z]+[0-9]+$ ]] || exit 2
  export CLOUDSDK_CORE_DISABLE_PROMPTS=1
  gcloud functions describe dpCapitalV1Api --gen2 --project="$project" --region="$region" --format='json(state,buildConfig.runtime,serviceConfig.revision,serviceConfig.availableMemory,serviceConfig.availableCpu,serviceConfig.minInstanceCount,serviceConfig.maxInstanceCount,serviceConfig.maxInstanceRequestConcurrency,serviceConfig.timeoutSeconds,serviceConfig.allTrafficOnLatestRevision)'
  gcloud run services list --project="$project" --region="$region" --format='table(metadata.name,status.latestReadyRevisionName,spec.template.spec.containerConcurrency,spec.template.spec.timeoutSeconds)'
  gcloud firestore databases list --project="$project" --format='table(locationId,type)'
  ;;
*) echo 'Use local or inspect PROJECT [REGION]' >&2;exit 2;;
esac
