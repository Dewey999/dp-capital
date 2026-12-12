#!/usr/bin/env bash
# Private, offline follow-up on the preserved Cloud Shell study.
# Arguments: study directory, matching SPY history JSON, quantile-report.json
set -euo pipefail
umask 077
export OPENBLAS_NUM_THREADS=1
here="$(cd "$(dirname "$0")" && pwd)"
study="$(realpath "$1")"
market="$(realpath "$2")"
weights="$(realpath "$3")"
panel="$study/stress-history.json"
python3 - "$panel" "$market" "$weights" <<'PY'
import json,sys
p,m,q=[json.load(open(s)) for s in sys.argv[1:]]
assert len(p)==36 and len(set(x['ticker'] for x in p))==36
assert q['unique_positive_training_origins']==12101 and len(q['parameters']['quantile_context'])==8
spy={b['date'] for x in m if x['ticker']=='SPY' for b in x['bars']}
assert all(b['date'] in spy for x in p for b in x['bars'] if b['date']>='2023-09-01')
PY
work="$(mktemp -d "$study/paired.XXXXXXXX")"
cd "$work"
echo "$work"
mkdir runs
python3 -c 'import json,sys; print(*[r["ticker"] for r in json.load(open(sys.argv[1]))],sep="\n")' "$panel" |
 xargs -P 2 -I% bash -ec 'node "$1/paired.cjs" "$2/stress-history.json" "$2/stress-reference.json" "$2/stress-actions.json" "$3" >"runs/$3.jsonl" 2>"runs/$3.log"' _ "$here" "$study" %
python3 - "$study/stress-metrics.jsonl" <<'PY'
import json,sys,glob
def rows(file):
    for line in open(file):
        a=json.loads(line)
        if a['side']=='put':
            yield (a['ticker'],a['date'],a['dte'],a['tier']),(a['k'],a['y'],a['p']['baseline'],a['p']['garch'])
old=dict(rows(sys.argv[1]))
assert len(old)==388381
for file in glob.glob('runs/*.jsonl'):
    for k,v in rows(file):
        ref=old.pop(k)
        assert ref[:2]==v[:2] and max(abs(x-y) for x,y in zip(v,ref))<1e-10
assert not old
PY
python3 "$here/paired.py" "$panel" "$market" runs "$weights"
python3 "$here/paired-score.py"
