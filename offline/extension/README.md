# Wheel research · fixed probabilities and selected strikes

**Decision.** Retain Quantile Context Blend (QCB) and GARCH Wide 5% (Wide5). Keep HAR-Range (HAR) and the 50/50 put blend in research. No candidate cleared the comparative accuracy and adverse-shock requirements. No production or API changes.

The original private 36-stock stress data and original QCB coefficients remain in Cloud Shell. These figures are from an additional 28-stock public panel. The public QCB uses the same archived formula with weights frozen from 12,302 positive prior-panel training cases. No holdout outcomes were used to fit the quantiles or EVT parameters. The original call weights cannot be inferred from the previous aggregate results.

## Fixed strike comparison

Entries are relative percentage reductions in log loss versus production, except for weekly expected calibration error (ECE in percentage points, lower is better). The three 75/25 call blends use QCB as their first component. GJR uses a fitted asymmetric GARCH variance. EVT replaces HAR survival beyond the training 90th percentile of standardized log returns with a continuous generalized Pareto tail. Its incremental effect is measured against QCB + HAR. The put mixtures average CDF probabilities at each identical strike.

| Side and model | Overall | Weekly | Up shock | Down shock | Weekly ECE |
|---|---:|---:|---:|---:|---:|
| Call production | 0 | 0 | 0 | 0 | 1.429 |
| Call QCB | 1.297 | 2.259 | 3.731 | −14.092 | 1.705 |
| Call HAR | 0.370 | 2.232 | 2.839 | −12.573 | 1.523 |
| Call QCB + HAR | 1.185 | 2.262 | 3.520 | −13.709 | 1.659 |
| Call QCB + GJR | 1.191 | 2.273 | 2.969 | −11.299 | 1.465 |
| Call QCB + EVT | 1.183 | 2.259 | 3.619 | −13.759 | 1.677 |
| Put production | 0 | 0 | 0 | 0 | 1.917 |
| Put Wide5 | 4.283 | 3.677 | −6.039 | 6.703 | 1.476 |
| Put HAR | 4.026 | 3.635 | −7.966 | 8.963 | 1.592 |
| Put Mix50 | 4.319 | 3.832 | −6.952 | 8.375 | 1.534 |
| Put HAR75 | 4.223 | 3.784 | −7.446 | 8.827 | 1.563 |

HAR lost 0.043% weekly to Wide5 (95% paired interval −0.534 to +0.456%). Its earlier weekly advantage failed to replicate. HAR gained 4.77% vs production in 2025 and 2.40% in 2026, compared with Wide5 at 4.59% and 2.68%. Mix50 gained 0.161% against Wide5 (−0.083 to +0.403%). The 20-session sensitivity gives −0.099 to +0.425%. Wide5 was better on 14, 30, 60 and 90 DTE. Mix50 was better on 1, 4 and 7 DTE. HAR gained 4.435% against Wide5 on equal-weight downside episodes but won only 7 of 13 (two-sided paired sign p = 1.0).

QCB improved all seven DTE buckets vs production. Each call blend regressed at 60 and 90 DTE. QCB gained 5.882% vs production on equal-weight upward episodes. The EVT blend gained 5.706%, winning 6 of 11 against QCB. None of the new call blends improved overall and upward-shock scores together. Combined QCB shock performance went from −0.53% in 2025 to +1.68% in 2026, different from the prior 19-stock pattern. Weekly log loss and calibration can move in opposite directions.

## Selection from the production engine's own strikes

Nearest model-estimated OTM probability among the same available tiers, with ties broken by distance then tier. Each of 15,771 weekly symbol-origin-horizon paths per side is counted once. The loss is pinball loss in log-return basis points, using positive log returns for calls and negated log returns for puts. It penalizes both insufficient distance and excess distance. Selection gain is relative to production's selection loss. Actual OTM uses strict closing-price inequalities. The three available choices may all miss a nominal target. See targetError in the CSV for the mean absolute forecast-target gap. There are no historical option listings, premiums, early assignment, slippage or fill assumptions here.

| Model | 70% realized OTM | 70% distance | 70% gain | 80% realized OTM | 80% distance | 80% gain |
|---|---:|---:|---:|---:|---:|---:|
| Call production | 73.90 | 3.44 | 0 | 83.91 | 5.71 | 0 |
| Call QCB | 74.87 | 3.60 | −0.40 | 82.51 | 5.28 | 2.51 |
| Call QCB + GJR | 74.75 | 3.58 | −0.33 | 82.23 | 5.21 | 2.79 |
| Put production | 73.46 | 3.45 | 0 | 84.33 | 5.86 | 0 |
| Put Wide5 | 75.02 | 3.70 | −0.05 | 82.67 | 5.26 | 4.47 |
| Put HAR | 75.15 | 3.71 | −0.09 | 82.98 | 5.34 | 4.86 |
| Put Mix50 | 75.09 | 3.70 | 0.06 | 82.83 | 5.30 | 4.79 |

The prior 19-stock forecasts were reused for a new selection diagnostic (prior-selection directory). At 80%, QCB gained 1.76%, Wide5 2.72%, HAR 3.88% and Mix50 3.30% against production. At 70%, respective gains were +0.03%, −0.04%, −0.08%, +0.02%. The prior QCB used annual expanding fits. This is supporting evidence on familiar data.

An 80% target still left only 10 of 87 upward-shock QCB calls OTM and 12 of 135 downward-shock HAR puts OTM. This is conditioning on extreme outcomes after the fact. These rates do not estimate ordinary assignment risk. QCB + GJR gained 0.285% vs QCB in 80% selection loss (nominal 95% interval 0.065 to 0.515%). This secondary endpoint does not override its weaker overall and upward-shock probability results.

## Design and limits

- See plan.md for the frozen panel and hypotheses. New securities were withheld from model development. The dates overlap prior research, so this is not a fully untouched future-period test. Results describe a chosen, survivor-biased sample. Calendar coverage varies by security.
- The replay used adjusted historical OHLCV from [us_stocks](https://github.com/eshaanmattoo/us_stocks/tree/b5277d1291c90e7d03ea983f25575cbec73f837a), and SPY plus a second close series from [dual-momentum-dashboard](https://github.com/pong0401/dual-momentum-dashboard/tree/c563df608c18e015bf5c5fa62d667244c426739b). Split-adjusted public proxies can include dividends and retrospective adjustments. They do not reproduce the original Alpaca IEX feed. Sources may share upstream data. The original price-check contract and production files remain unchanged.
- Origins start in 2025, with outcomes through December 4, 2026. A second close was required within 2% log distance. Rewarm after gaps, adjustment ratio jumps above 0.005 log units, the ILMN separation and uncorroborated shocks. Raw inputs and exclusion counts are described by source-coverage.txt (symbol, retained bars, rejected bars, ratio or manual cuts) and coverage.jsonl. Events require two days of OHLC and return checks at the archived tolerance. See checks.json for sources. Of 57 detected 2025–26 moves, 12 lacked corroboration and nine other verified events lacked eligible weekly paths. Missing corroboration can bias the stress sample. Earlier unverified warmup moves were also quarantined. No outcome substitutions.
- 10,504 of 13,311 scheduled origins passed. There were 5,088 invalid outcome rows and 30 unavailable strike slots, with 153,417 calls and 153,390 puts scored. Long-horizon HAR fallback was retained on 399 rows per side, zero weekly. Every within-side comparison uses the same sample. Mean fixed weekly distances were 6.519% puts and 6.506% calls approximately. Check exact values in the fixed CSVs.
- Weekly means 4 and 7 calendar days ending on a trading session. First average by ticker and origin, then by date for overall and weekly log loss. Other strata, calibration and descriptive distances use row weights. Clip OTM probabilities at one part per million. ECE uses ten equal-width bins. Bias is mean predicted minus realized OTM in percentage points.
- Use 5,000 paired circular block resamples of full origin dates to preserve within-date correlation and overlapping paths. Weekly blocks are 10 and 20 sessions, overall blocks 65 and 90. The intervals CSVs show nominal 95% and six-comparison Bonferroni intervals. Only the six planned weekly challenger versus leader contrasts are confirmatory. Secondary selection intervals are exploratory.
- A shock crosses 1.20 or 1/1.20 of the prior close at the open or close. Of 666 weekly shock rows per side, 261 were up and 405 down. Collapse first-event paths within ticker-event, then date. Consecutive event dates at most seven days apart form one episode. Across all shocks there were 36 events on 30 dates grouped into 19 episodes. Repeating by direction gives 11 upward and 13 downward episodes, which can overlap. Sign tests assume independent episode signs and have low power. These are not hundreds of independent observations.

## Reproduce

Use Python with NumPy, pandas, SciPy and DuckDB plus Node 24. Use an empty working directory. REPO is this checkout, US and ETF are the two pinned public checkouts above. MARKET is the previous market.json created by offline/public-panel.py with the same ETF checkout. development.json contains fixed training parameters, so the previous panel need not be replayed.

~~~bash
set -euo pipefail
export OPENBLAS_NUM_THREADS=1
ext="$REPO/offline/extension"
python3 "$ext/panel.py" "$US" "$ETF" > coverage
mkdir runs
cut -d' ' -f1 coverage | xargs -P 4 -I% bash -ec 'node "$1/../paired.cjs" new.json "$1/checks.json" new-audit.json "$2" extension > "runs/$2.jsonl" 2> "runs/$2.log"' _ "$ext" %
python3 "$ext/compare.py" new.json "$MARKET" runs
python3 "$ext/verify.py"
python3 "$ext/summary.py"
~~~

For the original private data run bash offline/extension/cloud.sh from this checkout in Cloud Shell. It discovers the saved study and fitted weights, checks all original put keys, labels, spots, strikes and forecasts, and checks the three archived Wide5 gains. Calls start after June 30, 2025. A new private results directory preserves the existing files. No market API calls. The private run requires Duy's Cloud Shell and has not been executed here.
