# Support and resistance calibration

The dashboard runs the released market-only engine. A research click captures its current ranking, up to eight nearby candidates per side and a predefined challenger before requesting Claude. Only a successful response can enqueue a contribution. Research-history reads, migrations and cached displays never enqueue. A run on a ticker without a usable local snapshot enters a separate research-only cohort. Older saved reports are outside this release.

The research panel discloses automatic contribution of structured fields. The collector allowlists the fields stored in the private bucket. The collector's server event time determines the earliest eligible outcome. Data is user-contributed observational evidence, without independent attestation of client inputs. Use independent market-only validation before any policy release.

## Staged deployment after approval

The dashboard enables collection after a successful policy-service response. In Cloud Shell, bash deploy.sh provisions and deploys this backend, preserving the holdout date across retries. Use the dashboard's existing account-scoped Realtime Database rules. Confirm in staging that another account cannot access an owner's or user's sharing subtree. The queue sits beneath the same private account root as research history. Do not grant public access to the study bucket. No changes to the existing research API are required.

1. Provision a dedicated private Cloud Storage bucket with public access prevention and uniform bucket access. Give the collector runtime service account object-create permission. Give the evaluator runtime service account read/write access on that bucket. Provision Secret Manager secrets containing service-owned Alpaca paper key ID and secret. Grant only the evaluator account secret access. Supported feeds require corresponding market-data access.
2. From this directory run `npm ci --prefix collector`. Set `STUDY_BUCKET` to the bucket name in `collector/.env.tracker-807d7`. Deploy the two new triggers using `firebase deploy --config firebase.json --only functions:level-study --project tracker-807d7`. The two RTDB paths cover the legacy owner and normal accounts.
3. Deploy the evaluator as a Cloud Run Job using the Dockerfile in `evaluator/`. Fix HOLDOUT_START as a future YYYY-MM-DD before examining outcomes. Example with operator-supplied bucket, service account, secret names and cutoff:

```sh
gcloud run jobs deploy dp-level-evaluator --project=tracker-807d7 --region=us-central1 \
  --source=evaluator --tasks=1 --parallelism=1 --task-timeout=3600s \
  --service-account="$EVALUATOR_ACCOUNT" \
  --set-env-vars="STUDY_BUCKET=$STUDY_BUCKET,HOLDOUT_START=$HOLDOUT_START" \
  --set-secrets="ALPACA_KEY_ID=$KEY_ID_SECRET:latest,ALPACA_SECRET_KEY=$SECRET_KEY_SECRET:latest"
```

4. Schedule the job daily using Cloud Scheduler and a service account with permission to run this job. Use the Google OAuth token option for the Cloud Run API. Example:

```sh
gcloud scheduler jobs create http dp-level-evaluator-daily --project=tracker-807d7 --location=us-central1 \
  --schedule='15 6 * * *' --time-zone=America/New_York --http-method=POST \
  --uri='https://run.googleapis.com/v2/projects/tracker-807d7/locations/us-central1/jobs/dp-level-evaluator:run' \
  --oauth-service-account-email="$SCHEDULER_ACCOUNT"
```

5. Smoke-test automatic contribution, account switching and a completed report in staging. Verify that only the dedicated bucket receives structured observations, the private queue drains, and production research works if collection is unavailable. Publish the dashboard only after approval.

## Scoring and release review

Cloud Run batches historical bars across observations of the same ticker, feed and month. It caches finished per-run scores privately. Daily reports aggregate the versioned scores, deduplicating near-identical predictions against the same price encounter. No browser reads this storage. Provider failures remain retryable. Persistently incomplete windows and splits have explicit exclusion records.

The fixed study uses the next five full sessions for a fresh approach to within 0.1 ATR of each zone midpoint. A full previous bar must have cleared that range. Reaction scoring allows the entry day plus two more sessions, with a close at least 0.6 ATR from the midpoint. Bars crossing both boundaries are ambiguous. The evaluator distinguishes breaks, gap-throughs, unresolved and untested levels. Research-only runs use a pre-capture 14-session mean true range. DTE is recorded separately from the uniform evaluation window.

The predeclared challenger prefers a confirmed role reversal within half an ATR of the closest unconfirmed level. It has no effect on live tiers. Review the paired baseline and challenger immediate levels, coverage, bounce-per-opportunity, unresolved and ambiguous outcomes, and the distribution across tickers. The report breaks out where Claude's recorded levels matched the immediate level, another captured candidate, or neither. Keep research-only observations separate from paired comparisons. Reserved symbols use a stable hash bucket; only their runs dated on or after HOLDOUT_START form the holdout. Earlier training windows must end before that date. Reports are observational; broad independent ticker/date replay and a fresh holdout are appropriate before shipping a tuned rule.

The signed-in owner can review a completed holdout report and explicitly publish the bundled candidate through Engine Progress. The server verifies the owner UID and the reviewed evaluation timestamp. A create-only release record activates that named policy for authenticated clients on their next load. Future algorithms require a new code release. With fixed market inputs and engine version, the output must be identical with collection on or off.

## Local verification

```sh
node --test collector/test.js
python -m pip install -r evaluator/requirements.txt
(cd evaluator && python -m unittest -v)
```
