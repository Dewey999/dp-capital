# Session safeguards and independent shadow evaluation

## Browser release

The worker and synchronous paths use the same history and quote eligibility rules. The watchlist remains available outside the regular session. A quote must originate in the current New York equity session and be at most 120 seconds old. At close, an expired quote is removed on repaint. Until the latest completed bar arrives, analysis can show insufficient history. Refresh history after the provider publishes the close. No polling or new API requests were added.

The page checks the latest completed session and the last 200 available daily bars, preserving shorter listing histories that pass the original engine minimum. Unknown calendar dates fail closed. The calendar covers scheduled sessions in 2026–28 only and needs renewal before 2029. Unscheduled halts and provider finalization cannot be inferred from a calendar. Ranking, weights, strike selection, Advanced Research and the calculation bundle are unchanged. Drafts changed during a journal save are retained.

## Strict shadow path

The separate Node adapter requires 200–750 continuous verified sessions, including the 180-session structural window and initialization history. Feed, symbol, final session, close, split basis and each bar's basis identifier must match. An open or close ratio outside (1/1.2, 1.2) needs separate corroboration on both sides of that boundary. This is a quarantine heuristic. It cannot prove provider correctness or identify every mixed basis. Never populate verification fields from a request parameter, a ticker label or a guessed corporate action.

The browser's existing history response has no demonstrated independent basis proof. Strict verification and integrated variance therefore run only in the isolated tool below. No Cloud Run task or automatic real-market collection was added. Do not label the v3 study live until the existing provider response can be verified and the first prospective issue and maturity are observed. The CLI consumes verified inputs supplied by a trusted adapter. Test fixtures are synthetic only.

Run from the repository root with private storage outside the checkout. See collector/fixture-v3.cjs for the input and settlement schemas. The CLI uses the actual issue time. Save the returned key and receipt. Supply a settlement envelope containing key and data, with the original receipt identity and dated bars. No partial issue-day candle is included. Expirations are calendar dates rolled back to the last available exchange session, without asserting that a listed contract exists. No forecast is issued when zero full future sessions remain. Path statistics exclude the rest of issue day.

```sh
node calibration/collector/shadow-v3.cjs "$PRIVATE_DIR" issue < verified-input.json
node calibration/collector/shadow-v3.cjs "$PRIVATE_DIR" settle < verified-settlement.json
node calibration/collector/shadow-v3.cjs "$PRIVATE_DIR" report
```

Each calculation digest owns a separate namespace. Only one receipt per symbol, feed, policy, issue session and DTE can be sealed. The store uses atomic create-only links on a local filesystem. Keep the exact issuing checkout and data directory for pending settlements. Use the old checkout to finish them after an upgrade. Never reissue or backfill. A checksum detects accidental changes and does not authenticate an untrusted writer.

Fixed-strike Brier and ten-bin calibration errors share outcomes. Selected strike comparisons require matching one-percentage-point distance bands and common volatility bands. The report tracks coverage among settled opportunities and counts issued and settled receipts separately. Structural summaries vary one factor at a time within matched strata and separate survival on closes from intraday penetration. These are descriptive diagnostics. Positive comparisons do not demonstrate causation or authorize changes. The legacy approximate replay is exploratory. Smooth mean reversion and weekend variance weights remain deferred pending data.

## Statistical release decision

Publication remains blocked. Every pair is one candidate minus production utility for an identical symbol and non-overlapping block. Resample symbol identities and common circular time blocks of lengths 2, 4 and 6. Carry missing cells with their symbols and dates. Use the least favorable null-centered lower bound. Preserve the existing trial ledger and alpha spending. Each future attempt requires new reserved observations.

The 30-symbol, 18-block unequal-coverage simulation uses 20,000 calibration panels per scenario, then 10,000 independent boundary-null and 10,000 effect panels per scenario. Innovations have scale 0.1 and are Gaussian or variance-matched Student t with five degrees of freedom. Correlations are 0, 0.5 and 0.8. The common correction is an upper tolerance order statistic computed before validation. The margin is 0.005 and the positive effect is 0.08. Results are in validation-v3-results.jsonl. The fixed resampling bank and the correction apply only to this design and attempt one. A live panel receives no calibrated bound.

At Gaussian correlation 0.8 the false-positive rate was 0.97%, with simultaneous upper limit 1.2592% above the 1.25% target. Power was 5.08%. No scenario established 80% power. Collect more independent market blocks and validate a preregistered design on new simulations before considering release. Do not tune on the validation seeds.

## Reproduce and roll back

Use a full Git clone, Node 22 and Python 3.12. Run in a virtual environment.

```sh
npm ci --prefix calibration/collector --omit=dev --no-audit --no-fund
python -m pip install -r calibration/evaluator/requirements.txt
node engine-src/build.cjs --check
node --test calibration/collector/test*.js
(cd calibration/evaluator && python -m unittest discover)
OPENBLAS_NUM_THREADS=2 python calibration/evaluator/validation_v3.py
bash calibration/stage-runtime.sh "$(mktemp -d)"
```

The stage script verifies frozen v1 and loads the exact v2 browser bytes from the original Git object. It imports the staged Python and Node services and verifies the original replay digest. The general deployment path invokes the same checks. This is a packaging test only. No cloud writes or job runs are needed for this browser release. Do not run the legacy deployment for the browser update. Keep the pinned cloud image, evidence revision and trial ledger intact. For browser rollback revert this merge as one unit, including cache version references. Retain the issuing checkout for any open shadow receipts.
