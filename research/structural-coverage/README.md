# Universal structural coverage research — Phase 5

Research-only branch: no production runtime, deployment, dependencies, API contracts or cloud resources changed. Comparator: main 31d85840a65f4ff811103be08dfefd8bebbbf932 (Phase 4). The owner's requirement is a generic fix across stocks, not symbol-specific overrides.

## Frozen research methods

1. Preserve every existing Phase 4 tier and all analytical levels and strike inputs. Apply the exact Phase 4 historical scan to the still-missing tiers with the already-loaded 750-session limit. Allow shorter strictly validated histories (60+) and a previously missing Immediate tier. Never scan unverified history.
2. If a tier still lacks historical evidence, consider a **separate estimate only**. Use one log-ATR step from the preceding outer edge, or equal log spacing between genuine anchors. Positive, rounded, distinct cents; omit an impossible gap rather than displace historical values. No evidence, historical confirmation, option strike, or predictive probability claim. This is exploratory presentation research, not structural selection. It must be unmistakably labeled if ever integrated.
3. For an old unverified discontinuity, consider a different strictly validated recent suffix for dated strikes, not a relaxed history checker. Require at least 180 completed sessions AFTER the latest still-unverified event, preserve original symbol/feed/basis/chronology/OHLCV and session checks, re-run the same engine, require matching spot and price basis, no provisional fallback and valid target/horizon. Existing valid strikes are untouched. No older data, historical-recovery prices or estimates enter this calculation. Test on actual data before considering integration.

## Archive screen

Private Phase 4 archive (111 securities, dates through 2025); same 2,156 eligible close-based origins with 20 completed forward sessions, 175 integrity exclusions. The screen uses up to 750 bars and the actual frozen Phase 4 runtime. No new outcomes, independent holdout, or tuning on 2026. 17,248 slots: Phase 4 15,437 (89.50%); expanded observed-structure recovery 15,457 (89.62%); hypothetical separate reference display 17,248 (100% of eligible slots). The latter adds 1,791 estimates, explicitly not structural. Near 180-session extrema: 748/1,624 Phase 4, 756 historical, 1,624 with estimates. Full eight-slot snapshots: 1,064, 1,080, 2,156. All prior displayed levels were preserved. The 20 new historical references had 8 contacts and 2 useful holds; the estimates had 769 contacts and 142 useful holds at equal-width 0.04 ATR. These are descriptive, not an accuracy improvement claim; no matched controls, and selection and timestamps overlap. The major coverage gain came from estimates, not historical evidence. Four focused synthetic test groups passed, including 210 varied snapshots and strict recent-suffix safety checks. No full browser regression or live provider test claimed.

## Reproduce

From the full research checkout:

    python3 research/structural-coverage/collect_examples.py --test
    node --test research/structural-coverage/test-candidate.cjs
    node research/structural-coverage/screen.cjs /private/path/panel.json 23 /private/path/archive-screen.json
    node research/structural-coverage/evaluate-collection.cjs /private/path/DP-Capital-Coverage-128.json.gz /private/path/report.json /private/path/optional-screenshot-quotes.json

The read-only collector fetches 128 symbols' split-basis daily histories for 2023 through Dec 14 2026, five examples' older history, and raw BMNR diagnostic bars, on IEX and SIP where available. It uses the existing service credentials in memory, never prints them, and outputs only a private market-data gzip. Never commit the data, quote inputs, or per-symbol replay reports. No trade or cloud mutations.

The optional local JSON is a mapping from a ticker to [screenshot price, screenshot previous close]. The replay treats those as approximate screenshot-derived quotes, not live data. Older pre-2023 rows are diagnostic only because the production calendar does not verify dates before 2023.

## Release status

Awaiting fresh 128-symbol data, feed/adjustment comparisons and cross-symbol validation. No change to production. If the results support a candidate implementation, integrate only after separately approved review with clear display labels and full source/bundle, worker, unit and browser tests. Genuine missing data, unresolved recent discontinuity or invalid inputs must stay unavailable.
