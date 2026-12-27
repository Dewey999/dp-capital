#!/usr/bin/env bash
# Offline only. Supply a directory containing the two full function archives.
set -euo pipefail
umask 077
here=$(cd "$(dirname "$0")" && pwd)
base=$(cd "${1:-.}" && pwd)
out=$(mktemp -d "$base/grok-review.XXXXXXXX")
echo "Private output directory: $out"
for name in api vault; do
  python3 -m zipfile -e "$base/$name.zip" "$out/original/$name"
  python3 -B "$here/install_grok.py" "$out/original/$name" "$out/candidate/$name"
  python3 -B "$here/../tests/verify_grok_backend.py" "$out/candidate/$name"
  python3 - "$out/candidate/$name" "$out/$name-candidate" <<'PYTHON'
import shutil, sys
shutil.make_archive(sys.argv[2], 'zip', sys.argv[1])
PYTHON
done
echo "Offline checks complete. No deployment performed."
