#!/usr/bin/env bash
# Run from an empty private work directory with two already-pinned public checkouts.
set -euo pipefail
umask 077
export OPENBLAS_NUM_THREADS=1
here="$(cd "$(dirname "$0")" && pwd)"
mkdir runs screened
python3 "$here/public-panel.py" "$1" "$2"
python3 "$here/screen-panel.py" "$2"
replay(){
  local panel="$1" audit="$2" output="$3"
  python3 -c 'import sys,json;print(*[s["ticker"] for s in json.load(open(sys.argv[1]))],sep="\n")' "$panel" |
    xargs -P 4 -I% bash -ec 'node "$1/paired.cjs" "$2" "$1/event-checks.json" "$3" "$4" > "$5/$4.jsonl" 2> "$5/$4.log"' _ "$here" "$panel" "$audit" % "$output"
}
replay panel.json audit.json runs
python3 "$here/paired.py" panel.json market.json runs
python3 "$here/paired-score.py"
python3 "$here/check-paired.py"
node "$here/paired-structure.cjs" panel.json runs > structure.json
mkdir screened/runs
replay screened.json screened-audit.json screened/runs
cd screened
python3 "$here/paired.py" ../screened.json ../market.json runs
python3 "$here/paired-score.py"
