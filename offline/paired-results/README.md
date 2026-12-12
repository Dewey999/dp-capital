# DP Capital probability research · 12 December 2026

Keep both benchmarks experimental. HAR-Range warrants a separate put confirmation. No call challenger displaced Quantile Context Blend (QCB). No production changes.

## Prior evidence

The prior 36-security call report recorded +1.793% weekly and gains of 2.176, 3.283, 1.204, 1.309, 2.354, 1.919 and 2.059% at 1, 4, 7, 14, 30, 60 and 90 calendar days. The archived screen confirms the weekly figure. The original final report did not establish shock robustness. An earlier 2026 development result was −2.430% across 87 shock rows.

The Cloud Shell stress log records 388,381 put rows, 36 securities, 132 events on 114 dates. Wide5 gained 1.591% weekly, 3.026% during shocks and 5.167% during downward shocks. Shock gains were +12.347%, −1.922%, +0.701% in 2024, 2025 and 2026. Plain GARCH gained 1.915% weekly and lost 0.321% on shocks. These archives cover different samples. The original Alpaca data and fitted call parameters were unavailable here. The tables below use independent replays with the existing formulas and new call fits.

## Interpretation

Each gain is 100 × (1 − model log loss / production log loss). Positive means better. These are strict terminal OTM probability forecasts at the same available production strikes, including ties as breaches. They measure neither realized assignment nor option profits. Average absolute weekly strike distance was 5.361% for calls and 5.378% for puts across every model. All models share the observed OTM rates of 83.737% and 83.790%. Weekly ECE is the mean absolute calibration gap weighted by counts in ten fixed equal-width probability bins, in percentage points. Smaller is better. Bias is forecast minus observed OTM frequency.

The tables use date-balanced loss for all horizons and weekly (4 and 7 DTE). Each ticker gets one average per date, then each date gets one vote. Other strata and calibration use individual forecasts. Friday is the subset of weekly paths ending Friday. Volatility is the trailing 10-to-60 session RMS ratio at origin, high from 1.25 and low below 0.8. Shocks use the archived open or closing price ratio ≥1.20 or ≤1/1.20 against the previous close anywhere after origin through expiry. No future shock flags enter predictions.

## Covered calls

| Model | all | weekly | Friday_weekly | shock | up | down | low | mid | high | ece_pp | bias_pp | brier |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Production | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.866 | -0.552 | 0.1276 |
| GARCH | -0.995 | 0.645 | 0.054 | -8.161 | -8.838 | 2.621 | 1.035 | -0.618 | 3.141 | 1.014 | -0.265 | 0.1270 |
| QCB | 0.905 | 1.589 | 0.681 | -5.179 | -5.164 | -5.408 | 1.954 | 0.446 | 3.146 | 0.807 | -0.520 | 0.1263 |
| Quantile | 0.402 | 1.621 | 0.793 | -4.932 | -4.891 | -5.579 | 1.969 | 0.487 | 3.167 | 0.657 | -0.400 | 0.1262 |
| HAR_range | -0.639 | 1.438 | 0.456 | -5.862 | -5.886 | -5.486 | 1.874 | 0.331 | 2.772 | 0.981 | -0.575 | 0.1263 |
| HAR_RV_proxy | -1.471 | 0.440 | -0.407 | -7.387 | -7.991 | 2.235 | 0.866 | -0.732 | 2.106 | 1.082 | -0.241 | 0.1272 |
| Markov | -2.339 | -1.148 | -1.672 | -12.914 | -14.837 | 17.711 | 0.338 | -4.092 | 2.133 | 1.326 | 0.839 | 0.1279 |
| FHS | -0.676 | 1.364 | 0.808 | -12.081 | -12.989 | 2.377 | 1.849 | 0.141 | 3.005 | 1.340 | 1.340 | 0.1263 |
| Student6 | -1.039 | 1.379 | 0.751 | -9.978 | -11.123 | 8.255 | 2.100 | 0.112 | 2.693 | 1.340 | 1.340 | 0.1264 |
| Split_t | -0.894 | 0.656 | -0.584 | -0.063 | 1.522 | -25.311 | 0.634 | -0.402 | 2.753 | 3.296 | -3.290 | 0.1277 |
| Empirical | -1.789 | -0.394 | -1.941 | 1.592 | 4.051 | -37.560 | -0.671 | -1.377 | 1.950 | 4.801 | -4.801 | 0.1293 |
| EVT | -1.792 | -0.393 | -1.942 | 1.489 | 3.939 | -37.532 | -0.664 | -1.378 | 1.946 | 4.793 | -4.793 | 0.1293 |
| Context | -1.207 | 0.567 | -0.402 | -1.358 | 0.397 | -29.308 | 0.706 | -0.521 | 2.312 | 2.973 | -2.958 | 0.1278 |
| Context_SR | -1.275 | 0.484 | -0.512 | -1.156 | 0.690 | -30.555 | 0.660 | -0.609 | 2.195 | 3.060 | -3.053 | 0.1279 |

| Model | dte1 | dte4 | dte7 | dte14 | dte30 | dte60 | dte90 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Production | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 |
| GARCH | -0.250 | 0.929 | 0.517 | -0.248 | -1.673 | -3.480 | -4.116 |
| QCB | 1.127 | 1.912 | 1.254 | 0.596 | 0.467 | 0.153 | 0.592 |
| Quantile | 1.352 | 2.022 | 1.236 | -0.010 | -0.527 | -1.474 | -0.410 |
| HAR_range | 0.584 | 1.644 | 1.173 | 0.163 | -1.333 | -4.092 | -3.950 |
| HAR_RV_proxy | -0.522 | 0.528 | 0.279 | -0.402 | -2.109 | -5.056 | -4.710 |
| Markov | -1.443 | -1.588 | -1.187 | -1.340 | -2.842 | -4.860 | -5.215 |
| FHS | 1.277 | 1.585 | 1.122 | 0.110 | -1.755 | -4.504 | -4.584 |
| Student6 | 1.338 | 1.792 | 1.051 | -0.039 | -2.331 | -5.234 | -6.026 |
| Split_t | -1.680 | 0.783 | 0.406 | -0.376 | -0.815 | -2.753 | -1.919 |
| Empirical | -3.460 | -0.363 | -0.622 | -1.366 | -1.330 | -3.170 | -1.764 |
| EVT | -3.456 | -0.361 | -0.620 | -1.364 | -1.335 | -3.192 | -1.781 |
| Context | 1.177 | 1.197 | 0.018 | -2.316 | -2.607 | -3.792 | -1.770 |
| Context_SR | 1.134 | 1.138 | -0.069 | -2.442 | -2.686 | -3.803 | -1.771 |

| Model | weekly2025 | weekly2026 | shock2025 | shock2026 | ordinary | tier0 | tier1 | tier2 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Production | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 |
| GARCH | 0.499 | 0.838 | -0.916 | -10.562 | 0.774 | 0.752 | 0.844 | 0.500 |
| QCB | 1.130 | 1.870 | 9.450 | -10.026 | 1.571 | 2.557 | 1.797 | 0.838 |
| Quantile | 1.294 | 1.752 | 9.228 | -9.624 | 1.596 | 2.703 | 1.778 | 0.850 |
| HAR_range | 0.837 | 1.877 | 8.972 | -10.778 | 1.430 | 2.127 | 1.699 | 0.770 |
| HAR_RV_proxy | 0.102 | 0.650 | 4.121 | -11.201 | 0.464 | 0.208 | 0.468 | 0.361 |
| Markov | -0.418 | -2.303 | -12.874 | -12.927 | -1.185 | -3.703 | -1.375 | -0.340 |
| FHS | 0.897 | 1.704 | 1.432 | -16.559 | 1.454 | 2.573 | 1.524 | 0.601 |
| Student6 | 0.818 | 1.845 | 6.188 | -15.335 | 1.456 | 2.989 | 1.588 | 0.446 |
| Split_t | -0.289 | 1.426 | 12.959 | -4.378 | 0.548 | 1.207 | 0.841 | 0.059 |
| Empirical | -1.619 | 0.633 | 13.665 | -2.409 | -0.556 | 0.209 | -0.373 | -0.938 |
| EVT | -1.616 | 0.633 | 13.640 | -2.538 | -0.553 | 0.215 | -0.372 | -0.938 |
| Context | 0.181 | 0.711 | 11.139 | -5.500 | 0.460 | 1.018 | 0.739 | -0.010 |
| Context_SR | 0.080 | 0.660 | 11.262 | -5.271 | 0.379 | 0.930 | 0.653 | -0.076 |

## Cash-secured puts

| Model | all | weekly | Friday_weekly | shock | up | down | low | mid | high | ece_pp | bias_pp | brier |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Production | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 1.662 | -0.656 | 0.1290 |
| GARCH | 1.608 | 2.161 | 3.179 | -0.828 | 15.471 | -5.002 | 1.510 | 2.500 | 2.801 | 1.342 | -0.377 | 0.1268 |
| Wide5 | 1.769 | 2.242 | 3.436 | 2.158 | 11.847 | -0.324 | 1.614 | 2.628 | 2.892 | 1.487 | -1.034 | 0.1269 |
| Quantile | 1.963 | 2.836 | 3.039 | 1.655 | 13.380 | -1.349 | 2.292 | 2.877 | 4.105 | 1.384 | 1.357 | 0.1263 |
| HAR_range | 2.125 | 2.737 | 3.525 | 3.036 | 4.074 | 2.770 | 2.302 | 2.831 | 3.688 | 1.259 | -0.731 | 0.1265 |
| HAR_RV_proxy | 1.733 | 2.391 | 3.642 | -1.439 | 13.343 | -5.226 | 1.844 | 2.569 | 3.458 | 1.287 | -0.360 | 0.1266 |
| Markov | 0.203 | 0.462 | 1.090 | -19.882 | 20.226 | -30.155 | 0.232 | 0.347 | 0.342 | 2.137 | 0.756 | 0.1281 |
| FHS | 1.972 | 2.657 | 2.883 | 1.944 | 13.365 | -0.981 | 2.151 | 2.669 | 3.989 | 1.081 | 1.052 | 0.1264 |
| Student6 | 1.885 | 2.687 | 2.820 | 0.994 | 13.473 | -2.202 | 2.170 | 2.683 | 3.967 | 1.179 | 1.097 | 0.1264 |
| Split_t | 0.216 | 1.359 | 0.504 | -4.600 | 25.791 | -12.385 | 0.637 | 1.091 | 3.610 | 3.959 | 3.959 | 0.1279 |
| Empirical | -0.051 | 1.138 | 0.174 | -4.910 | 26.730 | -13.015 | 0.350 | 0.831 | 3.658 | 4.264 | 4.264 | 0.1282 |
| EVT | -0.082 | 1.106 | 0.128 | -4.923 | 26.823 | -13.054 | 0.312 | 0.800 | 3.633 | 4.281 | 4.281 | 0.1282 |
| Context | -0.292 | 1.645 | 1.348 | -5.457 | 22.621 | -12.648 | 0.827 | 1.583 | 3.614 | 3.345 | 3.345 | 0.1273 |
| Context_SR | -0.489 | 1.482 | 1.168 | -6.080 | 23.633 | -13.691 | 0.654 | 1.434 | 3.479 | 3.502 | 3.502 | 0.1275 |

| Model | dte1 | dte4 | dte7 | dte14 | dte30 | dte60 | dte90 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Production | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 |
| GARCH | 1.471 | 3.884 | 1.233 | 1.444 | 1.542 | 1.150 | 0.673 |
| Wide5 | 1.418 | 3.921 | 1.387 | 1.611 | 1.779 | 1.335 | 0.831 |
| Quantile | 2.549 | 4.784 | 1.803 | 2.269 | 2.051 | 0.490 | 0.417 |
| HAR_range | 2.364 | 4.444 | 1.857 | 1.889 | 2.272 | 0.918 | 0.932 |
| HAR_RV_proxy | 1.314 | 3.992 | 1.587 | 1.708 | 1.762 | 0.968 | 0.751 |
| Markov | -0.823 | 2.009 | -0.621 | 0.238 | 0.679 | 0.570 | 0.362 |
| FHS | 2.095 | 4.746 | 1.566 | 1.928 | 2.089 | 1.054 | 1.169 |
| Student6 | 2.570 | 4.722 | 1.595 | 1.824 | 1.762 | 0.543 | 0.738 |
| Split_t | 1.507 | 3.777 | -0.002 | 0.413 | -0.118 | -1.362 | -1.143 |
| Empirical | 1.250 | 3.591 | -0.240 | 0.196 | -0.399 | -1.619 | -1.491 |
| EVT | 1.228 | 3.570 | -0.280 | 0.181 | -0.431 | -1.652 | -1.542 |
| Context | 2.303 | 4.053 | 0.304 | 0.134 | -1.105 | -3.473 | -4.149 |
| Context_SR | 2.229 | 3.947 | 0.120 | -0.043 | -1.381 | -3.747 | -4.435 |

| Model | weekly2025 | weekly2026 | shock2025 | shock2026 | ordinary | tier0 | tier1 | tier2 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Production | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 |
| GARCH | 2.223 | 2.105 | 8.080 | -9.699 | 2.191 | 4.045 | 2.276 | 1.273 |
| Wide5 | 2.040 | 2.503 | 10.785 | -6.434 | 2.277 | 4.725 | 2.311 | 1.198 |
| Quantile | 3.490 | 2.232 | 2.453 | 0.860 | 2.860 | 5.486 | 2.951 | 1.643 |
| HAR_range | 2.836 | 2.696 | 6.746 | -0.659 | 2.762 | 5.316 | 3.043 | 1.468 |
| HAR_RV_proxy | 2.430 | 2.432 | 9.112 | -11.947 | 2.468 | 4.376 | 2.569 | 1.496 |
| Markov | 0.717 | -0.099 | 5.635 | -45.294 | 0.493 | -0.356 | 0.023 | 0.784 |
| FHS | 3.339 | 2.049 | 3.110 | 0.784 | 2.689 | 4.997 | 2.856 | 1.563 |
| Student6 | 3.398 | 2.012 | 3.230 | -1.233 | 2.708 | 5.029 | 2.797 | 1.612 |
| Split_t | 2.469 | 0.221 | -6.248 | -2.960 | 1.380 | 3.582 | 1.373 | 0.318 |
| Empirical | 2.162 | 0.086 | -7.158 | -2.672 | 1.161 | 3.689 | 1.245 | -0.108 |
| EVT | 2.137 | 0.045 | -7.122 | -2.732 | 1.128 | 3.634 | 1.182 | -0.110 |
| Context | 2.215 | 1.045 | -7.028 | -3.892 | 1.686 | 3.240 | 1.831 | 0.771 |
| Context_SR | 2.001 | 0.945 | -8.270 | -3.899 | 1.535 | 3.075 | 1.678 | 0.616 |

## What changed under stress

From January 2, 2025 through December 11, 2026, the broad replay scored 137,135 calls and 137,134 puts on 487 origin dates. Each side had 41,493 weekly forecasts. Only 225 weekly rows per side crossed a shock, with nine upward and four downward ticker events on 11 distinct dates in total. Three stocks moved on November 23, 2026. Event-weighted and date-weighted diagnostics are in the robust CSVs. The shock percentages are descriptive and can be large when the baseline loss is small.

- Calls. QCB improved every DTE on this sample but its weekly shock gain changed from +9.45% in 2025 to −10.03% in 2026. Its equal-date shock gain was −5.40%, ranging from −10.33% to +0.04% when omitting one date. Standalone quantiles gained only 0.032% against QCB weekly (95% interval −0.173% to +0.230%) and regressed at 14 through 90 DTE against production.
- Puts. HAR-Range beat Wide5 by 0.506% weekly (0.029% to 1.068%) and 0.363% overall (−0.221% to 1.122%). Wide5 did better at 60 DTE. HAR-Range had a +2.03% equal-date shock gain against production, spanning −1.37% to +3.76% on date omission. Its weekly shock loss increased 0.66% in 2026. Pure quantiles won weekly but overestimated OTM frequency by 1.36 points and lost 1.35% on downward shocks.
- Absolute risk remains high. On 63 down-shock put rows, only one ended OTM. HAR-Range predicted about 82.52% OTM on average. On 162 up-shock call rows QCB predicted about 84.06% OTM versus 39.51% observed. This retrospective conditioning selects rare adverse outcomes. It cannot diagnose unconditional calibration or predict an impending shock.

Intervals are paired circular origin-date block bootstrap percentiles with 2,000 draws, seed 731, blocks of 10 sessions weekly and 65 overall. They are exploratory, unadjusted for multiple comparisons. The 19 stocks are a convenience sample with survivor and sector bias. Overlapping windows, common dates, the same training history across models and prior familiarity with these years limit inference. The second screen is a sensitivity analysis on overlapping data. It is not independent confirmation.

## Support and resistance

At each validated weekly origin and horizon the production outcome function evaluated the nearest zone once. Of 13,831 windows per side, support was missing in 3, untested in 4,887 and gapped through in 1,084. It held through expiry on 2,369 of 7,857 contacts (30.15%). Resistance was missing in 5, untested in 4,431 and gapped through in 1,003. It held on 2,428 of 8,392 contacts (28.93%). These are close-based holds after contact. Reaction counts, including unresolved cases, are in structure.json.

Production strikes already depend on structure. To isolate incremental information, compare the same regularized logistic correction to HAR-Range with and without two origin-only features exp(−absolute zone distance / ATR), zero if missing. A common offset for each side and horizon preserves strike ordering. Adding proximity increased weekly loss by 0.084% on calls and 0.166% on puts relative to the control. This specific correction failed. That result does not assess removing structure from strike selection.

## Reproduction and limitations

Source branch started at 99e8e4b. Engine sources, bundled engine, quant layer and calendar matched main 8f44bb0. All code is offline. Use Node 24, Python 3.12, NumPy 2.3.5, SciPy 1.17.0, pandas 2.2.3 and DuckDB 2.0.1. In an empty private directory run the following with REPO set to this repository's absolute path.

~~~bash
git clone https://github.com/Pubmarks/Datasets.git bars
git -C bars checkout ee56c986b923e3ae6ea3118d286a2552d921d2c5
git clone https://github.com/pong0401/dual-momentum-dashboard.git market
git -C market checkout c563df608c18e015bf5c5fa62d667244c426739b
bash "$REPO/offline/run-paired.sh" bars market
~~~

Use yearly OHLCV files and matching SPY closes. The sample includes every stock directory in the snapshot. Data start in 2023, origins in 2024. Each origin uses 200–750 completed, contiguous sessions. No interpolation. Spot and indicators are close-of-day values. Dynamic models update at each origin. Pooled fits use only expirations strictly before January 1 of each evaluation year. A 700-bar NVDA truncation reproduced all 13,398 matured rows exactly. The vectorized quantile fit matched the archived scalar optimizer on a 210-observation sample. Checks cover outcome orientation, strike monotonicity, uniqueness and common samples.

The public replication uses separately published OHLC checks in event-checks.json with the repository's 2% log tolerance. Upstream providers may overlap. It does not have Alpaca SIP provenance or full corporate-action records. Five unverified pre-2025 events quarantine crossing paths and restart warmup. Coverage records show 14,041 scheduled origins, 13,481 usable, 1,092 invalid path rows and four missing strike slots including training. Each HAR variant fell back to production variance on 54 evaluation rows per side. The screened directory repeats fitting and scoring after requiring adjusted close coverage and restarting at every absolute log adjustment-ratio change above 0.005, including possible dividends and vendor artifacts. SAP and TSM lacked comparators. QCOM had no eligible prefixes after these cuts. ACN and DELL lost windows. No adverse scores were filtered. Screened weekly QCB gained 1.610% but lost 6.788% on shocks. HAR-Range gained 2.753% weekly versus Wide5 at 2.259%, yet Wide5 gained 5.748% during shocks versus 3.761% for HAR-Range. The weekly paired advantage interval widened to −0.005% through +1.061%.

HAR_range uses overnight and Rogers–Satchell range variation. HAR_RV_proxy uses squared daily close returns because intraday realized variance was unavailable. Markov uses observed volatility states, estimated transition probabilities and integrated second moments. FHS uses seeded filtered historical simulation with 1,024 paths rescaled to HAR variance. Student6 is variance-standardized. Split_t estimates separate directional scales and sign mass. EVT fits generalized Pareto excesses beyond the training 90th percentile of directional HAR residuals and uses an empirical bulk. Quantile fits positive or negative magnitudes by side with a GARCH spot anchor. QCB mixes the call quantiles equally with the archived horizon switch. Wide5 preserves the archived downside mixture. These are separate side evaluations, not a proposed joint CDF.

For a private replay with the actual frozen call coefficients, frozen-stress.sh accepts a study directory containing the original stress files, matching SPY panel path and quantile-report.json path. It checks the archived 388,381 put keys, labels, strikes and forecast values before scoring. It restricts call scoring to dates after June 2025. That private run remains unexecuted. Never combine its results with these public samples. The existing benchmark files are unchanged.
