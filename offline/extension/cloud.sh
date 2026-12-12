#!/usr/bin/env bash
# No fetching market data. Never change the study, deployment or credentials.
set -euo pipefail
umask 077
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
here="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d "$HOME/dp-tail-comparison.XXXXXXXX")"
echo "Private results in $work"
cd "$work"
python3 "$here/locate.py" > inputs
mapfile -t files <inputs
study="${files[0]}"
market="${files[1]}"
weights="${files[2]}"
panel="$study/stress-history.json"
echo "Using $study, $market, $weights"
if ! python3 -c 'import numpy, pandas, scipy' 2>/dev/null; then
  python3 -m venv "$work/env"
  source "$work/env/bin/activate"
  python3 -m pip install -q numpy pandas scipy
fi
node --version
mkdir runs
python3 - "$panel" "$market" "$weights" "$here" > symbols <<'PY'
import sys,json,hashlib
from pathlib import Path
import runpy
p,m,q=[json.load(open(s)) for s in sys.argv[1:4]]
symbols=runpy.run_path(str(Path(sys.argv[4]).parent/'fetch-stress-panel.py'))['SYMBOLS'].split(',')
assert sorted(symbols)==sorted(x['ticker'] for x in p)
assert q['unique_positive_training_origins']==12101 and len(q['parameters']['quantile_context'])==8
assert any(x['ticker']=='SPY' for x in m)
for name in sys.argv[1:4]:
    print(Path(name).name,hashlib.sha256(Path(name).read_bytes()).hexdigest(),file=sys.stderr)
print(*symbols,sep='\n')
PY
xargs -P 2 -I% bash -ec 'node "$1/../paired.cjs" "$2/stress-history.json" "$2/stress-reference.json" "$2/stress-actions.json" "$3" extension > "runs/$3.jsonl" 2>"runs/$3.log" || { cat "runs/$3.log"; exit 1; }; echo "Completed $3"' _ "$here" "$study" % <symbols
python3 "$here/check-original.py" "$study/stress-metrics.jsonl"
python3 "$here/compare.py" "$panel" "$market" runs "$weights"
python3 "$here/summary.py" | tee summary.txt
