# Locked Phase 3 Company Information qualification

Run in a physically disconnected Linux browser with local synthetic providers; no real account, login or provider request. Browser-clock click capture to matching current DOM and two frame opportunities, not native display latency. All eight current cards and exact chart bar labels, current attached report/disclosures and immutable financial results checked for each click. In the successful earnings mode also the exact synthetic upcoming date, estimates and consensus history are checked, and the combined SEC+earnings warm cache is positively verified with no additional earnings requests. The separate degraded mode retains the prior deliberately failed earnings responses and records retries without suppressing them. Different fixture modes must not be pooled.

## four-arm-complete

16/16 valid pages; 10 trusted reopens per fresh page. Google Chrome for Testing 151.0.7922.34; exact arm hashes and trial order in the retained protocol. Number of paired samples is independent fresh pages, not clicks. medians and empirical tails are descriptive; p99 omitted below 100 per arm.

| Arm | Endpoint | Median / p95 / p99 (ms) | MAD | Paired page-median Δ [95% descriptive interval] |
|---|---|---:|---:|---:|
| main | domMs | 32.05 / 102.80 / — (n=40) | 13.15 | Reference |
| main | handlerMs | 32.15 / 103.00 / — (n=40) | 13.00 | Reference |
| main | firstReadyRafMs | 41.80 / 127.30 / — (n=40) | 17.20 | Reference |
| main | secondReadyRafMs | 55.70 / 172.70 / — (n=40) | 20.55 | Reference |
| p1 | domMs | 34.05 / 112.40 / — (n=40) | 9.75 | -0.18 [-20.75, 8.85] (n=4) |
| p1 | handlerMs | 34.10 / 112.40 / — (n=40) | 9.80 | -0.45 [-20.55, 8.85] (n=4) |
| p1 | firstReadyRafMs | 40.75 / 138.50 / — (n=40) | 11.00 | -0.10 [-20.75, 8.50] (n=4) |
| p1 | secondReadyRafMs | 58.35 / 175.10 / — (n=40) | 16.20 | 1.40 [-39.70, 12.25] (n=4) |
| p2 | domMs | 39.10 / 72.00 / — (n=40) | 12.00 | 10.07 [-22.60, 12.25] (n=4) |
| p2 | handlerMs | 39.20 / 73.50 / — (n=40) | 12.30 | 9.85 [-22.10, 12.60] (n=4) |
| p2 | firstReadyRafMs | 44.75 / 97.50 / — (n=40) | 13.00 | 12.62 [-24.35, 15.90] (n=4) |
| p2 | secondReadyRafMs | 64.60 / 156.40 / — (n=40) | 16.35 | 11.00 [-46.30, 20.00] (n=4) |
| p3 | domMs | 31.70 / 83.50 / — (n=40) | 10.55 | 0.75 [-18.20, 9.30] (n=4) |
| p3 | handlerMs | 31.75 / 83.60 / — (n=40) | 10.30 | 0.52 [-18.30, 9.30] (n=4) |
| p3 | firstReadyRafMs | 39.95 / 87.80 / — (n=40) | 13.20 | -0.70 [-15.95, 10.30] (n=4) |
| p3 | secondReadyRafMs | 59.55 / 127.40 / — (n=40) | 19.40 | -0.43 [-25.30, 20.80] (n=4) |

| Arm | ≥150ms DOM latency | SEC core + filings (total) | Additional earnings upcoming + history in measured reopens | Positive complete earnings cache proof |
|---|---:|---:|---:|---:|
| main | 2/40 | 4 + 4 | 0 + 0 | 4/4 |
| p1 | 1/40 | 4 + 4 | 0 + 0 | 4/4 |
| p2 | 1/40 | 4 + 4 | 0 + 0 | 4/4 |
| p3 | 1/40 | 4 + 4 | 0 + 0 | 4/4 |

Invalid trials (if any): 0. Full errors retained in trials.jsonl; no removal based on slow timing.

## four-arm-degraded

16/16 valid pages; 10 trusted reopens per fresh page. Google Chrome for Testing 151.0.7922.34; exact arm hashes and trial order in the retained protocol. Number of paired samples is independent fresh pages, not clicks. medians and empirical tails are descriptive; p99 omitted below 100 per arm.

| Arm | Endpoint | Median / p95 / p99 (ms) | MAD | Paired page-median Δ [95% descriptive interval] |
|---|---|---:|---:|---:|
| main | domMs | 27.15 / 93.20 / — (n=40) | 12.10 | Reference |
| main | handlerMs | 29.75 / 102.40 / — (n=40) | 13.10 | Reference |
| main | firstReadyRafMs | 36.65 / 139.60 / — (n=40) | 14.40 | Reference |
| main | secondReadyRafMs | 49.45 / 168.20 / — (n=40) | 19.95 | Reference |
| p1 | domMs | 24.45 / 65.50 / — (n=40) | 9.85 | -6.70 [-9.65, -3.10] (n=4) |
| p1 | handlerMs | 27.05 / 71.70 / — (n=40) | 11.75 | -7.57 [-13.40, -2.00] (n=4) |
| p1 | firstReadyRafMs | 32.30 / 82.40 / — (n=40) | 13.10 | -8.50 [-16.95, -4.10] (n=4) |
| p1 | secondReadyRafMs | 41.85 / 138.60 / — (n=40) | 15.25 | -11.78 [-21.50, -1.30] (n=4) |
| p2 | domMs | 30.80 / 63.90 / — (n=40) | 6.35 | -0.55 [-9.50, 0.70] (n=4) |
| p2 | handlerMs | 32.25 / 75.80 / — (n=40) | 6.75 | -3.00 [-9.85, 2.35] (n=4) |
| p2 | firstReadyRafMs | 40.55 / 90.80 / — (n=40) | 10.30 | -2.90 [-14.35, -0.95] (n=4) |
| p2 | secondReadyRafMs | 55.65 / 100.10 / — (n=40) | 15.15 | -4.20 [-13.90, 0.35] (n=4) |
| p3 | domMs | 34.40 / 99.20 / — (n=40) | 10.60 | 3.60 [-15.35, 38.75] (n=4) |
| p3 | handlerMs | 36.55 / 137.40 / — (n=40) | 10.60 | 2.17 [-17.50, 47.50] (n=4) |
| p3 | firstReadyRafMs | 45.20 / 158.50 / — (n=40) | 11.85 | 3.02 [-21.25, 60.75] (n=4) |
| p3 | secondReadyRafMs | 58.05 / 189.80 / — (n=40) | 16.75 | -0.43 [-18.90, 87.85] (n=4) |

| Arm | ≥150ms DOM latency | SEC core + filings (total) | Additional earnings upcoming + history in measured reopens | Positive complete earnings cache proof |
|---|---:|---:|---:|---:|
| main | 1/40 | 4 + 4 | 0 + 40 | 0/4 |
| p1 | 0/40 | 4 + 4 | 0 + 40 | 0/4 |
| p2 | 0/40 | 4 + 4 | 0 + 40 | 0/4 |
| p3 | 2/40 | 4 + 4 | 0 + 40 | 0/4 |

Invalid trials (if any): 0. Full errors retained in trials.jsonl; no removal based on slow timing.

Native Windows Edge/macOS Safari/Dock, physical input/display and live-provider/access/account isolation remain independent production qualification gates. Cross-zero latency intervals are not proof of parity; preserve any unfavorable point estimates and tail results.

## Phase 2 → Phase 3 direct comparison and decision

| Scenario | P2→P3 click→DOM pooled median | P2→P3 pooled p95 | Paired page-level median Δ and descriptive interval | First-ready RAF paired Δ and interval |
|---|---:|---:|---:|---:|
| Complete SEC + earnings cache | 39.10→31.70 ms | 72.0→83.5 ms | −4.80 [−12.00,+4.40] | −8.05 [−16.15,+8.40] |
| Warm SEC, failed earnings recovery | 30.80→34.40 ms | 63.9→99.2 ms | +3.35 [−5.85,+39.65] | +5.38 [−6.90,+62.80] |

The complete-warm point estimate improves while degraded mode is slower at the median and tail. Complete vs degraded are different workloads, not a paired comparison with one another. Retaining all outcomes, including the 68.75 ms degraded candidate page median against its paired P2 29.10 ms, is essential. In the original same-probe historical control even byte-identical production vs itself showed a false +/− differential; native system performance and strict nonregression are unresolved. Trace evidence shows the shared positioning/layout work, not a candidate-specific extra financial computation or extra requests. Do not remove viewport/layout guards, bypass retries or alter quantitative/accounting functions to improve the number. No FI runtime code changed in the candidate; the scope of these results is a local synthetic replay only.

All 32 scored pages and 320 trusted reopens passed the explicit current-node values (including eight SEC chart bar values and, in complete mode, synthetic upcoming earnings and consensus chart evidence), three disclosure state checks and request assertions. Each of 16 complete-mode pages had 1 SEC core +1 filings and one synthetic upcoming + one EPS-history request during setup, with **zero additional** SEC/earnings requests during measured reopens. Each of 16 degraded-mode pages also retained exactly one SEC core and one filings request, with one expected unsuccessful EPS-history attempt per reopen; no additional upcoming calls within the fixed provider failure TTL. This is unchanged across all four builds. No real SEC, Finnhub, Alpaca, Firebase, account or financial data request. Two-click complete pilot verified the stricter harness; first attempt failed at a pre-browser Python variable collision (retained in complete-pilot-harness-error.stderr). The harness was fixed before the scored matrix; no timing or correctness assertion weakened.

**FI performance/production gate remains unresolved: no strict nonregression result.** Preserve the locked candidate and the verified common cache paths; do not deploy merely because selected metrics improved. Exact frozen runtime local commit `81c46749892a13e36799f9b7c71d1ab686c19be8` (identical-tree remote checkpoint `01fcf0824edf2abcd7256df5bbf267905db1fef0`). Current comprehensive probe SHA-256 `7ada5bde44956fc21b8b7bd1e016fd9134e8e27900a38d825daf1faebc7ac236`. See separate raw data and direct matched-pair files for reproducibility and exact unrounded results.
