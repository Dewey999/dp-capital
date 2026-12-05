# Continuous support and resistance evaluation

The browser and scheduled Cloud Run job execute the same `v9-engine.js`. Policies contain the versioned, allowlisted calculation parameters in `collector/policies.js`. Both legacy policies retain their settings. Each development cycle tests one-step changes around every adjustable parameter of the approved baseline. Only an owner publication or rollback changes the active pointer.

## Research history and sharing

A successful Advanced Research request contributes structured observations through the existing private account queue. The dashboard retries its account-scoped outbox after sign-in, network recovery and refresh. **Import saved levels** in Research History submits eligible reports for the selected ticker. The collector reads the report from that account, preserves its original result timestamp and keeps only allowlisted fields. New-format reports share an account, ticker and original-report-time identity across both ingestion paths. A conservative legacy fingerprint suppresses older, unlinked reports with matching levels within the original collector's time window. Ambiguous legacy matches can suppress a genuine duplicate-looking report.

The observational scorer uses subsequent Alpaca sessions. Imports are research-only. The optimizer can use observed tickers for a portion of its development panel. It never uses research prices, reports, prompts, user snapshots or Claude to select or validate calculation policies.

## Market study and release decision

The job freezes a point-in-time sample of eligible Alpaca US equities and ETFs for each baseline. The shared worker uses completed IEX daily bars on the historical-close basis. Validation applies to this feed, price basis and study population. No raw price-bar archive is maintained. Development and reserved symbols use disjoint stable hash groups. The original holdout cutoff remains a lower bound on every trial. Training begins with at least six non-overlapping seven-session blocks, selects a bounded neighbor on earlier blocks and requires a positive result on later blocks.

The worker seals reserved forecasts before the next market open and evaluates them against the following five sessions plus two sessions for the reaction. It opens performance once at a fixed 126-session endpoint. Failed trials consume their reserved dates. Another candidate requires newly issued forecasts. Market data failures can be retried. Missing forward prices, split-basis discontinuities and missed forecast windows block release. Score receipts and issued forecasts are immutable.

Readiness requires at least 200 distinct stock/block encounters, 30 stocks, 30 prospective sessions and 12 disjoint market blocks. The fixed trial is longer than these minimums. The paired score rewards bounces, penalizes failures and includes adverse close severity and false breaks. Confidence bounds use stock and time-block clusters, a lag adjustment and a decreasing one-sided alpha allowance. The precision gate uses a prespecified 0.08 utility effect. Coverage, both sides, major levels, previously active level types, trend/volatility subgroups and stock consistency have separate regression gates. These checks estimate performance within the study population. A calendar date creates no entitlement to a release.

## Deployment and recovery

From an authenticated Cloud Shell at the reviewed commit, run `bash calibration/deploy.sh`. The script reads the existing project, verifies a private recovery snapshot, checks the exported live database rules in an emulator, retains the holdout and scheduler, updates the three study functions and runs the evaluator. It reuses the existing Alpaca secrets, job and service accounts. The primary research API and database rules receive no deployment. The recovery bucket keeps immutable policy, forecast, score and audit objects. Superseded object generations have a 30-day expiry. Release snapshots deduplicate object contents by source generation.

The owner can use **Engine Progress → Approved versions and rollback** to reactivate a previously approved policy. Every decision compares the reviewed revision against the active object generation. Identical requests are safe to retry. A separate committed recovery pointer distinguishes successful releases from interrupted writes.

For disaster recovery, run `python calibration/recovery.py restore-missing snapshots/<verified-release>` in authenticated Cloud Shell with the deploy script's Python dependencies installed. This fills absent objects with independently stored copies and verifies the committed policy before restoring a missing active pointer. A conflicting live pointer requires owner review. Snapshot manifests retain private queue backups by account and original rules for targeted operator recovery. Routine policy rollback preserves observations, holdout evidence and release history.

## Local verification

Run from the repository root.

```sh
python -m pip install -r calibration/evaluator/requirements.txt
node --test calibration/collector/test*.js
(cd calibration/evaluator && python -m unittest discover -v)
```

Tests use controlled data and in-memory object stores. Live rules verification, cloud IAM, existing backups and the service-owned Alpaca connection are checked during deployment.
