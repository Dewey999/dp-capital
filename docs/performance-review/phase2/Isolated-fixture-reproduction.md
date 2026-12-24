# Reproducing the cached-FI follow-up without provider or account access

Prepare the original review checkout at ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e, baseline at cfd94a894113f879f390e5ab47fd94e3e2fc0492 and locked candidate runtime 3903a8230030e8111c0d1b29de1f6a408d8cfc78 (later documentation-only commits are equivalent only after runtime-byte verification). Use a compatible Linux environment with Python Playwright 1.62.0, the verified Chrome-for-Testing 151.0.7922.34 headless shell, user namespaces and no dashboard credentials. Do not host the simulation on a public origin. Native Edge/Safari checks are separate.

With `fi-reopen.py`, `run-fi-matrix.py`, `summarize-fi-matrix.py` and `fi-matrix-report.py` together in your tools directory:

```sh
export CHROMIUM=/path/to/chrome-headless-shell
export DP_DISCONNECTED_FIXTURE=1
unshare --user --map-root-user --net \
  python /path/to/tools/run-fi-matrix.py /path/to/original-review /path/to/production /path/to/final /tmp/new-fi-matrix 10
python /path/to/tools/summarize-fi-matrix.py /tmp/new-fi-matrix > /tmp/new-fi-matrix/summary.json
python /path/to/tools/fi-matrix-report.py /tmp/new-fi-matrix > /tmp/new-fi-matrix/Measured.md
```

The script refuses to start without its isolation sentinel or with a default IPv4 route. The OS creates the browser inside the empty network namespace. The context is offline with service workers blocked and the resolver set to reject origins. Only in-process fixture responses are supplied; stock markup is adjusted solely in the ephemeral test response to omit speculative network hints and remap the Firebase scripts to inert fixture bytes. Those safety changes are identical in both arms; production code and origin guard are not changed. The test contains no real account login, token or credential. If namespace isolation is not available, do not run the online equivalent as a substitute. It is not a test of live authentication, allowed origins or provider latency.

Separate non-login feature checks can be run with the same environment and `unshare --user --map-root-user --net python /path/to/tools/offline-features.py /path/to/final smoke_fundamental`. The explicit allowlist contains the financial popup, SEC fallback, market calendar, retired observation-panel checks and Journal Notes; not the sign-in or Vault flows. Retain and report any failures; do not lower actionability thresholds or force hidden controls.
