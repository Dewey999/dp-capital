# Frozen evaluation design

Before reading new outcomes, reserve these symbols absent from the previous research panels. No performance-based replacements.

ALGN APP AXON BE BLDR CCL CIEN CSGP DECK DXCM EPAM GDDY GME GNRC ILMN IPGP IT MOH PAYC PODD RDDT SNPS TTD ULTA VEEV VRSN XYZ ZBRA

Use all available validated origins from 2025 forward, reporting 2026 separately. Public development uses prior 19 stocks. Fixed public call coefficients and tail parameters train only on their labels matured through 2024. The new panel is an unseen-security test on familiar calendar years, not a prospective time test. Evaluate only once after code and candidate list are frozen. No refits to test outcomes. Require contiguous exchange sessions, 200 warmup bars, matching second close series, and published two-day OHLC corroboration for any extreme move. Retain exclusions. Public adjusted data are a research proxy only.

On private Alpaca data preserve GARCH Wide 5% and HAR-Range across the full 2024–26 stress replay. Score calls only after the original quantile training cutoff (June 30, 2025). Use no post-cutoff training outcomes. Private data are previously examined stress data.

Primary put challenger is equal CDF mixture of HAR-Range and Wide5. Secondary is 75% HAR-Range and 25% Wide5. Include standalone HAR-Range versus Wide5. Call challengers are QCB with a 25% HAR-Range component, a 25% asymmetric GJR-GARCH component, and a 25% HAR-standardized EVT correction above the matured development 90th percentile, continuous at the threshold. No winner selection on test. Keep baseline strikes, probabilities, and log loss clipping. Weekly = 4 and 7 DTE. Score overall, ordinary, annual, DTE, grouped extreme shocks, calibration and distances. Evaluate choices from the actual available engine tiers nearest 70% and 80% OTM on common weekly paths, ties closer to spot. Use directional log-return pinball loss and realized terminal OTM. No claim about historical options listing, fills or premiums.

Use common-date circular block bootstrap, 10 origin sessions weekly, 65 overall, with longer-block sensitivity, simultaneous Bonferroni intervals for the six primary weekly comparisons. For shocks aggregate first event per path and group nearby dates within 7 calendar days into episodes, use leave-one-episode-out checks and paired sign tests. Require evidence of accuracy and adverse-tail improvement, not a favorable point estimate alone. No deployment.
