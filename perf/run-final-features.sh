#!/usr/bin/env bash
set -u
R=$1
D=$2
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
export DP_DISCONNECTED_FIXTURE=1
[[ $(git -C "$R" rev-parse HEAD) == 81c46749892a13e36799f9b7c71d1ab686c19be8 ]]||exit 4
mkdir "$D"||exit 5
printf '%s\n' "$(date -u +%FT%TZ)" "$(git -C "$R" rev-parse HEAD)" "$($CHROMIUM --version)" >"$D/metadata.txt"
run(){
 local id=$1; shift
 printf '%s %s started\n' "$(date -u +%FT%TZ)" "$id" >>"$D/progress.txt"
 "$@" >"$D/$id.out" 2>"$D/$id.stderr"
 local rc=$?
 printf '%s %s %s\n' "$(date -u +%FT%TZ)" "$id" "$rc" | tee -a "$D/status.txt"
}
for f in smoke_fundamental smoke_sec_history smoke_market_calendar smoke_observation_panel; do
 run "$f" unshare --user --map-root-user --net python "$R/perf/offline-features.py" "$R" "$f"
done
run journal_pointer_witness unshare --user --map-root-user --net python "$R/perf/journal-page-diagnostic.py" "$R"
run journal_keyboard unshare --user --map-root-user --net python "$R/perf/journal-keyboard-check.py" "$R"
run multitab unshare --user --map-root-user --net python "$HERE/multitab-disconnected.py" "$R"
printf '%s\n' "$(date -u +%FT%TZ)" > "$D/COMPLETE"
