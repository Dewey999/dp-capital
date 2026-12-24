# Terminal Performance Engineering — Phase 2 baseline

Frozen before implementation on 2026-12-24 UTC:
- Production Git ref `cfd94a894113f879f390e5ab47fd94e3e2fc0492` (PR #71). Pages deployment run `51540631697`, completed successfully. Three independent read-only public probes each of HTML, release manifest, market JS and NBIS saved SEC report matched the exact Git bytes; output in `results/public-baseline.txt`. No authenticated request or login.
- Codex review branch `ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e`; reviewed runtime at `6c79de7f07a2d8096f9f72c4d41a4933e044690a`. Production is the exact merge base. Preserve the published review evidence. The baseline includes the latest SEC coverage fixes; no separate FI research or backend patch is absorbed.
- Independently reconstituted the sharded SEC manifest from 26 pinned index files, verified every index SHA-256 and all 4,377 company report SHA-256 hashes, and compared the complete ticker→report digest mapping to production: exact. The report bytes, engine source/bundle, existing client services, backend integration sources and public financial reports are unchanged at this checkpoint.
- Original changed-file totals independently reproduced: 879,180→619,264 raw bytes; 342,703→177,915 gzip level 6. This does not measure total page weight or live authenticated latency.

## Promotion criteria
Use the matched production and Codex references, preserve all numerical outputs, data freshness, authentication, account isolation, and provider budgets. Retain real user-facing gains without creating material regressions. Distinguish offline synthetic scenarios from actual public network probes and native browser/live account coverage. No holdout access, paid research, or sign-in. No cloud service change. The owner authorized deployment after all applicable gates pass; unresolved material issues block production. Inspect any new main commits immediately before promotion.
