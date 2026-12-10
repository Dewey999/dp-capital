# Directional Intelligence — isolated research stage

This directory is research only, separate from the active structural calibration contract. No dashboard or deployed service imports it. It makes no predictions available to users and cannot promote models.

## Contract v0

- Completed daily bars, one Alpaca feed per run, exchange session calendar, split-adjusted history. Fixed read-only engine policy distance-v1. The 252-session rolling window is identical at feature extraction for all horizons. Research data is retrospective/corrected, not a point-in-time archive; current ticker universe selection can bias results. Later shadow evaluation must address this.
- Outcomes are future closing log returns relative to the latest completed close (not an intraday quote). Bull/bear labels are beyond +/-0.25 * ATR/price * sqrt(horizon); inside is sideways. This threshold is predeclared, not optimized. A support/resistance event is conditioned on the zone being touched; a break is any subsequent close beyond the far edge by 0.1 origin ATR. Untested levels are missing, not holds.
- Technical inputs come from read-only current engine indicators, ranked structural levels, EWMA, and advisory GARCH fit. Additional normalized returns, market correlation, relative strength and confirmed swings are research inputs.
- Fit logistic and gradient boosting as competing multiclass directional classifiers on chronological development folds. Choose by mean log loss; fit selected model before independent temperature calibration; final test never selects parameters. Quantile regression and a calibration-only interval adjustment, independent conditional event classifiers and GARCH/EWMA evaluation. Evaluate against training-only class priors, unconditional return quantiles, historical variance. Purge every partition boundary by label end date.
- No deploy gate yet. Before release: robust calendar-block confidence intervals, per-symbol/regime/holdout diagnostics, controls for repeated tests and correlated/overlapping samples, point-in-time and feed parity, independent live frozen forecast capture, inference artifact/version contract, internally consistent scenario/interval output, owner approval. A model that fails its benchmarks must not display actionable probabilities. Custom dates require validated horizons, not interpolation. Intraday forecasts are not supported by this contract.

## Run locally or Cloud Shell

Use Python 3.11+ and Node 22. Credentials only in environment for read-only download; no keys in Git or logs. Data and reports ignored by Git. No existing cloud study or scheduled evaluator touched.

```sh
python3 -m venv .venv
.venv/bin/pip install -r forecast-research/requirements.txt
node --test forecast-research/test-features.cjs
OMP_NUM_THREADS=2 .venv/bin/python -m unittest discover -s forecast-research -p 'test_*.py'
# With authorized ALPACA_KEY_ID and ALPACA_SECRET_KEY in environment:
.venv/bin/python forecast-research/download.py --start 2018-01-01 --end 2026-12-09 --output forecast-research/market.json
node forecast-research/dataset.cjs forecast-research/market.json forecast-research/dataset.jsonl
OMP_NUM_THREADS=2 .venv/bin/python forecast-research/evaluate.py forecast-research/dataset.jsonl forecast-research/report.json
```

Reports are research diagnostics only. No calibrated live forecast is claimed by a passing unit test or a retrospective report.
