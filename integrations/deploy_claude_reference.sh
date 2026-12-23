#!/usr/bin/env bash
# Owner-run, existing Gen2 functions only. No GitHub merge, IAM changes,
# paid Claude calls, extra resources or credential exports.
set -euo pipefail
umask 077
REF=${1:?Usage: bash deploy_claude_reference.sh FULL_REVIEW_COMMIT_SHA [--deploy]}
MODE=${2:---preflight}
[[ "$REF" =~ ^[0-9a-f]{40}$ ]] || { echo 'Use the exact reviewed commit SHA.' >&2; exit 1; }
[[ "$MODE" == --preflight || "$MODE" == --deploy ]] || exit 1
P=tracker-807d7
R=us-central1
FNS=(dpCapitalV1Api dpCapitalVaultPilot)
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
BASE="https://raw.githubusercontent.com/Dewey999/dp-capital/$REF"
mkdir -p "$W/integrations" "$W/assets/js"
for f in claude_reference_patch.py claude_reference_quote.py; do
  curl -fsSL "$BASE/integrations/$f" -o "$W/integrations/$f"
done
curl -fsSL "$BASE/assets/js/exchange-calendar.js" -o "$W/assets/js/exchange-calendar.js"
for F in "${FNS[@]}"; do
  mkdir -p "$W/$F/source"
  gcloud functions describe "$F" --gen2 --project="$P" --region="$R" --format=json > "$W/$F/config.json"
  jq -e '.state=="ACTIVE" and .environment=="GEN_2" and .eventTrigger==null and .serviceConfig.allTrafficOnLatestRevision==true and (.serviceConfig.revision|type=="string")' "$W/$F/config.json" >/dev/null
  SRC=$(jq -er '.buildConfig.sourceProvenance.resolvedStorageSource | "gs://\(.bucket)/\(.object)#\(.generation)"' "$W/$F/config.json")
  [[ "$SRC" != *null* ]]
  gcloud storage cp "$SRC" "$W/$F/original.zip" --project="$P"
  unzip -q "$W/$F/original.zip" -d "$W/$F/source"
  python "$W/integrations/claude_reference_patch.py" "$W/$F/source/research.py" "$W/assets/js/exchange-calendar.js"
  python -m py_compile "$W/$F/source/research.py" "$W/$F/source/claude_reference_quote.py" "$W/$F/source/claude_reference_calendar.py"
  # Verify that the exported source still routes authenticated requests to
  # research.py; actual auth and account-vault code is left untouched.
  python - "$W/$F/source/main.py" <<'PY'
import pathlib,sys
s=pathlib.Path(sys.argv[1]).read_text()
assert 'research.connect(data,uid)' in s and 'research.run(data,uid)' in s
PY
  echo "$F preflight passed; serving revision $(jq -r '.serviceConfig.revision' "$W/$F/config.json")"
done
cmp "$W/${FNS[0]}/source/research.py" "$W/${FNS[1]}/source/research.py"
echo 'Both actual exported research modules passed the exact source gate.'
[[ "$MODE" == --deploy ]] || exit 0
BACKUP="$HOME/.dp-capital-reference-rollback-$(date -u +%Y%m%dT%H%M%SZ)"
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
    --entry-point="$(jq -er '.buildConfig.entryPoint' "$CFG")" --trigger-http --quiet
  gcloud functions describe "$F" --gen2 --project="$P" --region="$R" --format=json > "$W/$F/after.json"
  jq -e '.state=="ACTIVE" and .serviceConfig.allTrafficOnLatestRevision==true' "$W/$F/after.json" >/dev/null
  [[ $(jq -r '.serviceConfig.revision' "$CFG") != $(jq -r '.serviceConfig.revision' "$W/$F/after.json") ]]
  echo "$F ACTIVE revision $(jq -r '.serviceConfig.revision' "$W/$F/after.json")"
done
echo 'Backend deploy completed. Verify authenticated Claude connect capability in both credential modes before frontend merge; no paid AI calls were made.'
