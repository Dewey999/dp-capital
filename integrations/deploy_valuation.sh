#!/usr/bin/env bash
# Owner-run, existing Gen2 functions only. No GitHub merge, IAM changes,
# paid provider calls, extra resources or credential exports.
set -euo pipefail
umask 077
REF=807140e86ac0c4c4b09a51be9726b52052e1cd10
MODE=${1:---preflight}
[[ "$MODE" == --preflight || "$MODE" == --deploy ]] || exit 1
P=tracker-807d7
R=us-central1
FNS=(dpCapitalV1Api dpCapitalVaultPilot)
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
BASE="https://raw.githubusercontent.com/Dewey999/dp-capital/$REF"
curl -fsSL "$BASE/integrations/valuation.py" -o "$W/valuation.py"
echo "44940d489740f64ec08dcc6109cadb545372cb78aaae80e269f4b4de2fd3b9ad  $W/valuation.py" | sha256sum -c -
python3 -m py_compile "$W/valuation.py"
for F in "${FNS[@]}"; do
  mkdir -p "$W/$F/source"
  gcloud functions describe "$F" --gen2 --project="$P" --region="$R" --format=json > "$W/$F/config.json"
  jq -e '.state=="ACTIVE" and .environment=="GEN_2" and .eventTrigger==null and .serviceConfig.allTrafficOnLatestRevision==true and (.serviceConfig.revision|type=="string")' "$W/$F/config.json" >/dev/null
  SRC=$(jq -er '.buildConfig.sourceProvenance.resolvedStorageSource | "gs://\(.bucket)/\(.object)#\(.generation)"' "$W/$F/config.json")
  [[ "$SRC" != *null* ]]
  gcloud storage cp "$SRC" "$W/$F/original.zip" --project="$P"
  unzip -q "$W/$F/original.zip" -d "$W/$F/source"
  echo "42654bc5940ac644f4f9e1baa71467afd1ba35ed9df4cd0d0d79fbb765366369  $W/$F/source/valuation.py" | sha256sum -c -
  grep -q 'valuation.fundamentals' "$W/$F/source/main.py"
  cp "$W/valuation.py" "$W/$F/source/valuation.py"
  echo "$F preflight passed; serving revision $(jq -r '.serviceConfig.revision' "$W/$F/config.json")"
done
[[ "$MODE" == --deploy ]] || exit 0
BACKUP="$HOME/.dp-capital-valuation-rollback-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -m 700 "$BACKUP"
for F in "${FNS[@]}"; do
  mkdir -m 700 "$BACKUP/$F"
  cp "$W/$F/original.zip" "$BACKUP/$F/original.zip"
  # Keep full original deployment metadata private for rollback; never print it.
  cp "$W/$F/config.json" "$BACKUP/$F/config.json"
done
echo "Private rollback exports: $BACKUP"
for F in "${FNS[@]}"; do
  CFG="$W/$F/config.json"
  gcloud functions describe "$F" --gen2 --project="$P" --region="$R" --format=json > "$W/$F/recheck.json"
  # Stop if another project task deployed a different revision after preflight.
  [[ $(jq -r '.serviceConfig.revision' "$CFG") == $(jq -r '.serviceConfig.revision' "$W/$F/recheck.json") ]]
  [[ $(jq -c '.buildConfig.sourceProvenance.resolvedStorageSource' "$CFG") == $(jq -c '.buildConfig.sourceProvenance.resolvedStorageSource' "$W/$F/recheck.json") ]]
  gcloud functions deploy "$F" --gen2 --project="$P" --region="$R" \
    --source="$W/$F/source" --runtime="$(jq -er '.buildConfig.runtime' "$CFG")" \
    --entry-point="$(jq -er '.buildConfig.entryPoint' "$CFG")" --trigger-http --quiet --format=none
  gcloud functions describe "$F" --gen2 --project="$P" --region="$R" --format=json > "$W/$F/after.json"
  jq -e '.state=="ACTIVE" and .serviceConfig.allTrafficOnLatestRevision==true' "$W/$F/after.json" >/dev/null
  [[ $(jq -r '.serviceConfig.revision' "$CFG") != $(jq -r '.serviceConfig.revision' "$W/$F/after.json") ]]
  echo "$F ACTIVE revision $(jq -r '.serviceConfig.revision' "$W/$F/after.json")"
done
echo 'Both services updated. Verify live valuations in DP Capital.'
