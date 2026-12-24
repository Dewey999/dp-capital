# Focused cached Company Information reopening check

The initial 2-pair smoke measured from a trusted click until a follow-up Playwright command observed matching DOM and waited two animation frames. Cached reopen appeared slower (115.6 ms → 160.05 ms), but those endpoints include automation transport and scheduling. They have **not** been discarded. The follow-up times landmarks entirely in the page to distinguish synchronous work, first observed matching DOM and frame delivery. This is a different metric, not a calibration of the original absolute numbers.

**Protocol frozen before measurement:** six paired pages with production vs. final runtime (AB), interleaved with two byte-identical production pairs (AA). AB orders AB/BA alternate. Ten trusted reopens per fresh, primed browser page, three sections expanded, all eight card values and chart label verified, from closed and visible. Each proof requires one core and one filings fixture call across the **entire page**, zero extra calls on reopen. The browser never logs in. This is a disconnected simulated-identity lab, not hosted verification. Source, browser versions and probe details in the paired comparison and protocol.

DOM = earliest observed time of complete matching cached data; handler = click capture to end of event bubbling (not exclusively app CPU); RAF = first and second requestAnimationFrame opportunity after matching content. These do not measure physical pixels. Page-level bootstrap resamples complete pairs. The 10 samples within a page are correlated. p95/p99 suppressed until 20/100 underlying events; no p99 estimates from a handful of clicks.

## Production vs final

6 complete pairs, 12 page attempts, 0 invalid. All included pages retained values and request counts: True.

| Endpoint | Production | Final | Paired page-median Δ (descriptive 95% bootstrap) |
|---|---:|---:|---:|
| handlerMs | 32.15 / 70.40 / — (n=60) | 39.15 / 170.80 / — (n=60) | 10.13 [-10.45, 18.72] |
| domMs | 27.80 / 69.40 / — (n=60) | 35.00 / 162.10 / — (n=60) | 10.90 [-7.10, 16.50] |
| firstReadyRafMs | 39.55 / 85.30 / — (n=60) | 45.95 / 206.70 / — (n=60) | 9.90 [-11.28, 25.23] |
| secondReadyRafMs | 57.05 / 121.00 / — (n=60) | 64.65 / 229.70 / — (n=60) | 15.03 [-16.18, 30.95] |

## Noise control: identical production vs itself

2 complete pairs, 4 page attempts, 0 invalid. All included pages retained values and request counts: True.

| Endpoint | Copy A | Copy B | Paired page-median Δ (descriptive 95% bootstrap) |
|---|---:|---:|---:|
| handlerMs | 32.75 / 77.10 / — (n=20) | 28.55 / 56.00 / — (n=20) | -9.95 [-27.60, 7.70] |
| domMs | 27.30 / 73.30 / — (n=20) | 25.70 / 49.40 / — (n=20) | -8.15 [-22.55, 6.25] |
| firstReadyRafMs | 39.95 / 98.20 / — (n=20) | 34.75 / 67.70 / — (n=20) | -14.02 [-37.85, 9.80] |
| secondReadyRafMs | 60.75 / 124.70 / — (n=20) | 52.00 / 94.90 / — (n=20) | -23.12 [-59.50, 13.25] |

Raw events, request proofs, signatures and fixed run order are retained. A/A variability is observed on two pairs only, not an upper bound on noise. A confidence interval containing zero does not prove non-regression. Native-browser and live provider/account validation remain separate gates.
