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
## Grok research · offline preparation

Use the original complete function archives named api.zip and vault.zip in a private directory. The Python-only review subset is insufficient for deployment. With Python 3.10+ run

```sh
bash integrations/prepare_grok.sh /path/to/private/directory
```

The script extracts fresh copies, checks the reviewed main.py and research.py hashes, adds the Grok route and adapter, runs offline tests with fake auth and provider transports, and writes two private candidate ZIPs. No service is changed. Never publish these exports. If either check fails, discard the candidate and review the current serving sources.

The authenticated grok-research route accepts a session xAI key. It bypasses vault lookup and shares the existing per-instance research lock, prompt, context allowlist, reference and expiration checks. The dashboard uses the session API. Saved Claude keys remain separate. Grok reports are transient. Requests made at different times include their own current timestamp and validated price.

Confirm Grok 4.7 access, response usage, citation format and search billing before release. max_turns limits agentic turns. Parallel tools are disabled and excess reported searches are rejected after the request. This cannot guarantee a billing ceiling. Verify current function revisions and rollback copies before any approved rollout. Release the compatible backend before the dashboard. Roll back the frontend first and restore the corresponding original function revisions. Paid testing and deployment require owner approval.
