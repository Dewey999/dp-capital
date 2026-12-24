#!/usr/bin/env bash
set -u
R=$1
D=$2
export DP_DISCONNECTED_FIXTURE=1
[[ ${DP_EXPECTED_LOCKED_COMMIT:-} =~ ^[0-9a-f]{40}$ && $(git -C "$R" rev-parse HEAD) == "$DP_EXPECTED_LOCKED_COMMIT" ]]||exit 4
[[ -z $(git -C "$R" status --porcelain --untracked-files=no) ]]||exit 6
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
run multitab unshare --user --map-root-user --net python "$R/perf/multitab-disconnected.py" "$R"
printf '%s\n' "$(date -u +%FT%TZ)" > "$D/COMPLETE"
