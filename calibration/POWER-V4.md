# Paired utility detection study

## Decision

Keep v3 as the frozen false-positive benchmark. V4 is an offline challenger. The release hold, alpha ledger, browser, scheduled job, rankings and observation storage are unchanged. No automatic promotion or extra data request is possible from this module.

This is a sensitivity study of a statistical test. The percentages measure detection of an additive utility improvement with a known synthetic effect. They do not measure S&R accuracy, option expiration probabilities or portfolio returns. The original 0.97% is the observed v3 rate on its original seed. Fresh samples will vary.

## Design

The boundary null is an improvement of 0.005 and the alternative is 0.08. The first attempt has a 1.25% one-sided budget. All comparisons use disjoint null and effect samples, and identical data across methods for each sample. The benchmark has 30 symbols, 18 non-overlapping blocks, unequal coverage, permanent symbol effects, a shared AR(1) shock and independent observation noise. Innovations have standard deviation 0.1. Gaussian and variance-matched Student t with five degrees of freedom are tested at eight correlation values. This is a fixed finite grid. The covariance scale and missingness are assumptions. Calibration cannot be transferred to live data or later alpha slots.

The pilot used a generalized least squares score for each correlation model and centered residual likelihood to account for uncertainty in the model. Its strong-correlation results were poor. Pilot outputs remain in validation-v4-pilot.jsonl for transparency. Pilot calibration seeds begin at 462000 and evaluation seeds at 465000.

V4 adds a second score for persistent shocks. A Cholesky transform decorrelates the block means under the strongest modeled dependence. Each transformed innovation is clipped to ±2.5 before projection onto the transformed intercept. The combined statistic is the larger of this robust score and the pilot score minus one. The entire combination has one shared critical value calibrated against all scenarios. Neither score gets the true simulation correlation as input. Both are monotone in a common positive utility shift. No choice between methods after viewing a holdout is permitted.

Calibration starts at seed 472000, using 30,000 panels per scenario and 120,000 at correlation 0.8. The worst upper tolerance rank targets 1.05% with a 1% family error allowance split across 16 scenarios and two calibrated methods. Evaluation starts at seed 475000 with 10,000 null and 10,000 effect panels per scenario, increased to 50,000 each at 0.8. V4 release checks use exact one-sided binomial limits with 5% total error split across 32 endpoints. The paired detection comparison uses two-sided exact McNemar tests with a six-comparison Bonferroni adjustment.

In validation-v4-short.jsonl, v2 is the original lag-one test. Its high apparent power comes with excessive false alarms in correlated scenarios. v2Matched uses a new common tolerance threshold for the same lag-one statistic. v3 reuses the unchanged bootstrap and original correction. v4 is the new challenger. A reduction in false alarms can lower power, so compare both endpoints together. No short-window scenario met the power requirement.

## Evidence requirements

With the Gaussian covariance known exactly, the optimal linear test on the same block means would have approximately 57.3%, 23.8% and 6.8% power at correlations 0, 0.5 and 0.8. The planning mode calculates this optimistic benchmark and the effect needed for 80% power. These are model-specific planning estimates.

The extended experiment is a separate feasibility calculation. It uses 60 symbols and 900 blocks with a fixed maximum-variance test and a nominal Gaussian tail of 0.8%. It keeps symbol effects persistent and accounts for unequal coverage. Linear combinations of independent Gaussian terms are sampled exactly in aggregate. Heavy-tailed innovations are simulated individually. Results cover six scenarios beginning at seed 468000. At seven trading sessions per block, 900 blocks would require 6,300 sessions, roughly 25 years. This is deliberately a different evidence budget and method. It is neither a short-window performance claim nor a recommendation to wait 25 years.

## Reproduction

Use the evaluator Python environment. Run from calibration/evaluator.

```sh
OPENBLAS_NUM_THREADS=1 python validation_v4.py
OPENBLAS_NUM_THREADS=1 python validation_v4.py --extended
python validation_v4.py --planning
python -m unittest discover
```

The analysis function accepts only a preordered matrix of candidate minus production utility, with the exact prespecified missingness mask. It returns a research score and always withholds calibrated release eligibility. Preserve the reserved trial and collect independent real-world evidence before considering any new protocol.

## Paired results on fresh simulations

Each percentage uses the same trials for both methods within a row.

| Noise | Correlation | Trials per outcome | V3 detection | V4 detection | V3 false positives | V4 false positives |
|---|---:|---:|---:|---:|---:|---:|
| Gaussian | 0 | 10,000 | 0.00% | 5.87% | 0.00% | 0.02% |
| Gaussian | 0.5 | 10,000 | 0.12% | 0.83% | 0.00% | 0.02% |
| Gaussian | 0.8 | 50,000 | 5.066% | 5.626% | 0.974% | 0.972% |
| Student t | 0 | 10,000 | 0.00% | 5.87% | 0.00% | 0.01% |
| Student t | 0.5 | 10,000 | 0.06% | 0.85% | 0.00% | 0.06% |
| Student t | 0.8 | 50,000 | 4.56% | 4.60% | 0.852% | 0.828% |

The last row is inconclusive (adjusted p = 1). The five other detection differences were significant at the family 5% level. The largest simultaneous upper false-positive limit across all 16 short scenarios was 1.109%. These results do not restore the original uncorrected v2 power. The extended design achieved 85.06% to 95.32% detection in the six synthetic scenarios, with all six clearing both simulation confidence gates.
