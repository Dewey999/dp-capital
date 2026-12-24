# Phase 5 — Release-protection and numerical evidence audit

## Result

**PASS for frozen runtime identity, exact offline evidence and archive preservation.** This is not a production GO. Native Edge/Safari/Dock, live provider/account, performance-tail qualification and controlled release gates are separate.

A fresh public Git reference read (read only; no login, deploy or remote write) identified:

| Reference | Public SHA |
|---|---|
| Current main / rollback baseline | cfd94a894113f879f390e5ab47fd94e3e2fc0492 |
| Phase 1 | ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e |
| Phase 2 | 98d73c400ac5da4ca5106488bef8cc2ece130dfa |
| Phase 3 | 9e1e30430e9832a326c74c6ed5cbf5dec9fa9325 |
| Frozen Phase 4 runtime | 41f810a92c0994fb820035e1497206e066b90542 |
| Phase 4 review/docs head | 74715b27ea108954bea8e19ca130a6ac6b60bcf9 |
| Independent FI Phase19 research | f00773918c5da98051bbef716bba71bb8242635e |

The five pinned local worktrees were clean and exact. Main is an ancestor of the frozen P4 candidate. Phase4 published runtime tree `d860647a484810578775a331517e483fa15da0da` is the **exact same Git tree** as the local final lock `c67ec2482f5706aff3fa8b27672b555b71e9fc62` tested in Phase 4. The public review/docs head differs from that runtime tree only in review/non-runtime materials; explicit diff for index, manifest, assets, client services, worker, engine, integrations, research19, validation-status, and scripts is empty.

On the actual frozen P4 worktree, `node engine-src/build.cjs --check` and `node scripts/prepare-release.cjs --check` both exited zero. Independently recomputed every local runtime fingerprint at all five versions and matched the manifest and HTML build IDs. All 14 hashes in the published Phase4 final2 qualification manifest independently match their receipts. The referenced tested Git tree is identical to the public frozen runtime. The prior exact parity and full unit result are legitimately reusable rather than repeating unchanged calculations.

- Phase4 frozen confirmation: **207/207 unit tests** (zero failures, cancellations, skips or todo) on the exact prior local Git tree.
- Five-version replay: 150 strict complete snapshots for each of the four candidates versus production, each five malformed worker protocol rejections. The final P4 has the additional original 120 exact snapshots (270 synthetic comparator cases across the two harnesses; not independent market outcomes).
- Calendar parity 20,820 exact date-window comparisons; 3,042 additional integrated boundary comparisons and 302 defensive-copy cases; Historical Validation reopening 16/16.
- Verified final worker, calendar and engine component SHA256 matches both Phase4 sampled direct VM and worker studies. These studies apply to the frozen analytical component code, not to every dashboard interaction or real-provider performance.
- Engine source and bundle bytes unchanged from main through P4. Bundle SHA256 `bff98ef9daf576271ac1c963aa7242d81022dda69fbd6b9b360db3f401afdb27`.

No new market research or sealed holdout access. Numeric comparisons were previously synthetic; no invented real market accuracy or provider freshness claim.

## Source size, dependencies and protection

Fingerprint-covered runtime: all HTML shell, local executable JavaScript (including calendar/worker and lazy module), CSS. Gzip estimates compress each file separately at level 6, not measured HTTP transfer or server compression. The fixed 20-file set is identical by path across all versions.

| Runtime | Raw bytes | Per-file gzip6 bytes |
|---|---:|---:|
| Current production | 1,293,440 | 445,391 |
| Phase 1 | 1,033,487 | 280,585 |
| Phase 2 | 1,035,562 | 281,267 |
| Phase 3 | 1,039,122 | 282,474 |
| Frozen Phase 4 | 1,041,822 | 283,286 |

Phase4 vs production: **−251,618 raw bytes (−19.45%); −162,105 gzip6 bytes (−36.40%)**. Phase4 vs Phase3: +2,700 raw bytes (+0.26%), +812 gzip6 bytes (+0.29%) from bounded engineering changes. These are not latency or full-page bandwidth measurements. The 26 on-demand SEC pin index JSON assets (generated in Phase1, retained through P4) are separately measured in the raw JSON and are not included in the local executable/style/HTML totals.

The 3 external script URLs are the same pinned Firebase 10.14.1 SDK components in all five HTML shells; no added external stylesheets. The research-only benchmark package manifests are not production runtime dependencies. The existing validation-status package blob is unchanged. No backend or integration change: the entire integrations source tree matches production exactly.

Exact unchanged Git tree IDs (all public tracked records, verified only tree metadata and source):

| Protected path | Production and frozen P4 tree |
|---|---|
| assets/sec/history (4,377 history members) | ecf51cc2ac20edac37823d6b4b94290bc2b02fe2 |
| research19 | c31cc478e38324c49d214716ed809d9f9c1b9fd7 |
| integrations/fundamental | 0aea3652e2b85b7f10d6127366b6f0f8c7d9f330 |
| engine-src | c313087d294b4958d8158d09c394f4b8d29eee23 |

The complete `assets/sec` diff between main and Phase4 contains exactly the 26 additive letter pin index files, with no changes/removals to the existing SEC data. No FI research integration, account/credential modification, or Cloud Shell/backend changes are authorized by this check. No account or sealed holdout access.

If Phase5 makes no runtime changes, the correct performance/numerical row is an exact P4 alias, **not** a claimed independent performance upgrade or wholly new test result. Recheck P5 final integration tree and current main/independent FI ref before any approved publication.

## Reproduction

Use full read-only local worktrees at the exact listed revisions: `terminal-phase5-main`, `terminal-phase5-p1`, `terminal-phase5-p2`, `terminal-phase5-p3`, `terminal-phase5-p4`, plus `terminal-phase5-root` checked out at exact Phase4 docs head for public receipts. All Git network protocols and lazy-fetch paths are disabled. No provider/account/market/holdout data needed.

```bash
python -B verify-release-protection.py /path/to/worktrees /path/to/output
```

The raw `release-protection.json` contains exact IDs, all runtime path sizes, hashes, dependencies, archived evidence checksum verification and numeric counts. Prior full test logs remain in the public Phase4 docs at `engine/final2-qualification/`; the exact frozen tree is the evidence bridge. This release-qualification audit reused that evidence deliberately rather than rerunning a previous costly benchmark.
