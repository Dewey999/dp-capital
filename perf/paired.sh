#!/usr/bin/env bash
set -euo pipefail
baseline=${1:?baseline worktree}
output=${2:?new output directory}
mkdir -p "$output"
for label in control rc; do test ! -e "$output/$label.jsonl";done
for i in 1 2 3 4;do
 order="control rc"
 if ((i%2==0));then order="rc control";fi
 for label in $order;do
   folder=.
   if [ "$label" = control ];then folder=$baseline;fi
   python perf/replay.py "$folder" 1 >>"$output/$label.jsonl"
 done
done
