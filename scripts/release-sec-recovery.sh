#!/usr/bin/env bash
# Run in the owner's Cloud Shell. No secrets, configuration or IAM edits.
set -euo pipefail
umask 077
project=${1:?project}
region=${2:?region}
revision=${3:?expected revision}
function_name=dpCapitalV1Api
args=("$function_name" --project="$project" --region="$region" --gen2)
describe(){ gcloud functions describe "${args[@]}" --format="$1"; }
check_revision(){
  describe json | python3 -c '
import sys,json
f=json.load(sys.stdin)
s=f["serviceConfig"]
if not (f["state"]=="ACTIVE" and f["buildConfig"]["runtime"]=="python312" and s["revision"].split("/")[-1]==sys.argv[1] and s["allTrafficOnLatestRevision"] is True):
    sys.exit("Stopped. Serving state differs from approved revision.")
' "$revision"
}
check_revision
work=$(mktemp -d "$HOME/sec-release.XXXXXXXX")
cd "$work"
printf 'Private rollback directory %s\n' "$work"
source_uri=$(describe json | python3 -c '
import json,sys
b=json.load(sys.stdin)["buildConfig"]
s=b.get("sourceProvenance",{}).get("resolvedStorageSource") or b["source"]["storageSource"]
print("gs://"+s["bucket"]+"/"+s["object"]+("#"+str(s["generation"]) if s.get("generation") else ""))')
gcloud storage cp "$source_uri" original.zip --quiet >/dev/null 2>&1 || { echo "Source archive unavailable. Stopped.";exit 1; }
curl -fsSL https://raw.githubusercontent.com/Dewey999/dp-capital/f00773918c5da98051bbef716bba71bb8242635e/integrations/fundamental/sec_fundamentals.py -o reviewed.py
echo '74d1a3bd697a06e626374eed89083d51b91c06c74d8930d2bd978e4e597d5538  reviewed.py' | sha256sum -c -
python3 - <<'PY'
import pathlib,zipfile,hashlib
with zipfile.ZipFile('original.zip') as z:
    if len(z.namelist())!=len(set(z.namelist())) or any(p.startswith('/') or '..' in p.split('/') for p in z.namelist()):raise SystemExit('Unexpected archive')
    z.extractall('source')
p=pathlib.Path('source/sec_fundamentals.py')
if not p.is_file():raise SystemExit('No root normalizer. Stopped.')
s=p.read_text()
t=pathlib.Path('reviewed.py').read_text()
start=s.index('def normalize(')
end=s.index('def fundamentals(')
if hashlib.sha256(s[start:end].encode()).hexdigest()!='131db16df33b78d5cb094b26568ac3d6083e184c23451b50c2f2326266790a85':
    raise SystemExit('Serving normalizer differs from Phase 20. No changes applied.')
if 'from sec_reliability import cached' not in s or 'REVIEWED_REVENUE' in s:raise SystemExit('Unexpected integration. Stopped.')
patched=s[:start]+t[t.index('# Verified consolidated statement bases.'):t.index('def fundamentals(')]+s[end:]
code=compile(patched,str(p),'exec')
ns={}
exec(code,ns)
assert ns['normalize'](None,None,'HOOD',1783879)['partial']
assert len(ns['REVIEWED_REVENUE'])==3
p.write_text(patched)
with zipfile.ZipFile('original.zip') as z:
    changed=[n for n in z.namelist() if not n.endswith('/') and (pathlib.Path('source')/n).read_bytes()!=z.read(n)]
    if changed!=['sec_fundamentals.py']:raise SystemExit('Unexpected diff')
print('Phase 20 verified. Only sec_fundamentals.py changed.')
PY
touch empty.ignore
check_revision
gcloud functions deploy "${args[@]}" --source="$work/source" --ignore-file="$work/empty.ignore" --quiet --format='value(state)'
describe 'table(state,serviceConfig.revision,serviceConfig.allTrafficOnLatestRevision)'
