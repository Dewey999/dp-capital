# Phase 6: directly reported latest quarterly statement receipts
Review-only evidence; no network, dashboard account or production reads/writes.

`extract_latest_statement_evidence(raw, root, namespaces, *, submissions, ticker, cik, latest, source_url, asof)`
accepts the official latest 10-Q's already fetched XBRL bytes, the exact parsed root and
namespaces from the existing parser, and the matched SEC filing metadata. Invoke after
parse and before optional labels; no wider endpoint rights, market-data request, or label
requirements. Returns `None` or an independent `supplemental_not_merged` output. Scope:
domestic plain common equity with filing and security-cover identity; an exact accession
and SEC archive path, report and filing dates, Q1–Q3 and non-amendment; identity/metadata
corroboration from DEI facts; one direct 70–110 day quarter ending on the official report
date; ambiguity, annual/YTD, subsidiary/operating partnership/security classes, debt,
ADR and unsupported units are withheld. Usable direct results include fact tag, reported
decimals, context ref, fact ID, original SHA-256 and source. Exact `NetIncomeLoss` means
parent-attributable income, not whole consolidated `ProfitLoss` and not
`NetIncomeLossAvailableToCommonStockholdersBasic`.

28 issuer source replays, 1 predecessor excluded, all current documents' manifest hashes
checked. Seven safe quarters (NEE, PLD, NVDA, PFE, TSLA, UNH, XOM); the latter five agree
in all 15 compared numeric facts with same-accession Phase 5 references. The UI gate should
separately require matching CIK/ticker/official latest periodic filing date/end/accession
and that core latest-quarter history is explicitly older. Never append to or overwrite
core quarterly rows, TTM, margins, valuations or chart inputs. With the current captured
core data, only NEE and PLD merit a visible supplemental card (both 183 days newer);
NVDA/PFE/TSLA/UNH/XOM show no redundant cards. No issuer names are special-cased.

| Symbol | Core last quarterly | Direct quarter | Revenue | Parent net income | Diluted EPS |
|---|---|---|---:|---:|---:|
| NEE | 2026-03-31 | 2026-07-01–2026-09-30 | $8.090B (utility regulated and unregulated operating revenue) | $4.775B | $2.28 |
| PLD | 2026-03-31 | 2026-07-01–2026-09-30 | $2.387518B | $817.103M | $0.86 |

Cautions: PLD total consolidated net earnings before attribution are $879.902M;
earnings available to common stockholders are $815.734M. Both differ from $817.103M.
NEE's $4.367B total consolidated net income and FPL's $5.421B revenue are not the
verified parent net-income and consolidated revenue fields shown above. There is no
growth assumption or stale/fresh comparison of period values.

5 synthetic adversarial groups pass. `latest-quarter-replay.json` preserves all 28
qualified/withheld findings; `latest-quarter-replay.log` gives local thread-only timing
(27 parsed instances, one parse + five helper runs per issuer, plus one issuer without a
qualifying fetched instance). Runtime demonstrates no additional XML parse or request;
it is not a live endpoint latency result.
