# Bounded Phase 6 accounting audit
Review-only, 28 admitted current issuers; no new calculation or production change. Amounts USD unless unavailable. Raw proof/accessions and missing TTM metrics in companion JSON.
|Ticker|Health period|Base debt/partial LT debt USD|Basis or withholding reason|Missing TTM fields|
|---|---|---|---|---|
|AAPL|2026-09-26|N/A / 78114000000|Explicit balance-sheet commercial paper + current/noncurrent term debt $80.111B. Separately reported finance leases excluded; not universal total debt definition.|None|
|AMZN|2026-09-30|N/A / N/A|Direct LT debt $180.887B conflicts with observed current + noncurrent sum $179.952B; short-term borrowings and finance lease balances separate, no safe total.|grossMargin|
|BAC|2026-09-30|N/A / N/A|Reported LT debt $318.687B and other ST borrowings $62.230B plus secured financing; no full debt definition, bank funding noncomparable.|fcf, grossMargin, operatingMargin, fcfMargin|
|BRK-B|2026-09-30|N/A / N/A|No dimensionless consolidated debt fact in captured latest instance; insurance/industrial group components cannot be summed blindly.|grossMargin, operatingMargin|
|CAT|2026-09-30|N/A / N/A|Consolidated current/noncurrent debt proof absent in latest raw dimensionless facts, including financing subsidiaries; no safe total.|netIncome, netMargin|
|COST|2026-11-22|N/A / 6161000000|Current maturities and noncurrent term debt sum to $6.161B; debt-instrument carrying amount $6.173B differs; no comprehensive total evidenced.|None|
|GOOGL|2026-09-30|126118000000 / N/A|Reported/direct component debt per core provenance; no new sums proposed.|None|
|JNJ|2026-09-27|N/A / N/A|Short-term borrowings + noncurrent LT debt $44.651B, source labels verified; raw statement presentation and exhaustive debt definition unavailable.|operatingMargin|
|JPM|2026-09-30|460160000000 / N/A|Reported/direct component debt per core provenance; no new sums proposed.|fcf, grossMargin, operatingMargin, fcfMargin|
|KO|2026-10-02|41546000000 / N/A|Reported/direct component debt per core provenance; no new sums proposed.|None|
|META|2026-09-30|N/A / 83669000000|Current + noncurrent term debt $83.669B, debt instrument carrying amount $84B; no comprehensive total evidenced.|revenue, grossMargin, operatingMargin, netMargin, fcfMargin|
|MSFT|2026-09-30|N/A / 35481000000|Direct term debt $35.481B, finance lease liability $70.973B separately reported, debt instrument carrying amount $41.269B differs; no automatic sum.|None|
|NEE|2026-03-31|N/A / 97785000000|March CompanyFacts stale vs Sept latest filing; raw current debt components exist but no stale/current mix.|revenue, netIncome, fcf, grossMargin, operatingMargin, netMargin, fcfMargin|
|NVDA|2026-10-25|32371000000 / N/A|Reported/direct component debt per core provenance; no new sums proposed.|revenue, netIncome, grossMargin, operatingMargin, netMargin, fcfMargin|
|PFE|2026-09-27|62671000000 / N/A|Reported/direct component debt per core provenance; no new sums proposed.|revenue, grossMargin, operatingMargin, netMargin, fcfMargin|
|PLD|2026-03-31|N/A / 34669592000|March CompanyFacts stale; latest September debt $36.832482B is direct LT debt, not comprehensive total; no stale/current mix.|fcf, grossMargin, fcfMargin|
|RDDT|2026-09-30|N/A / N/A|No explicit consolidated issuer debt tag in latest raw instance; absence is not proof of zero.|grossMargin|
|RIVN|2026-09-30|N/A / N/A|Noncurrent LT debt $4.446B only, debt instrument carrying $4.475B differs, finance lease noncurrent $99M separately reported; no total.|None|
|SBUX|2026-09-27|N/A / 13276900000|Current/noncurrent term debt $13.2769B; debt instrument carrying amount $13.3841B differs, negative equity; no comprehensive total.|grossMargin|
|SHOP|2026-09-30|N/A / N/A|No explicit consolidated debt tag in latest captured raw, absence not proof of zero.|None|
|SOFI|2026-09-30|3862925000 / N/A|Reported/direct component debt per core provenance; no new sums proposed.|fcf, grossMargin, operatingMargin, fcfMargin|
|SPCX|2026-09-30|38844000000 / N/A|Reported/direct component debt per core provenance; no new sums proposed.|revenue, netIncome, fcf, grossMargin, operatingMargin, netMargin, fcfMargin|
|TSLA|2026-09-30|N/A / 7956000000|Base debt withheld; independently verified same-filing debt plus finance leases $9.523B already available via optional filing evidence.|None|
|TSM|N/A|N/A / N/A|IFRS foreign-currency and ADR scope unsupported in US-GAAP USD normalizer.|revenue, netIncome, fcf, grossMargin, operatingMargin, netMargin, fcfMargin|
|UNH|2026-09-30|74331000000 / N/A|Reported/direct component debt per core provenance; no new sums proposed.|grossMargin|
|V|2026-09-30|22071000000 / N/A|Reported/direct component debt per core provenance; no new sums proposed.|grossMargin|
|WMT|2026-10-31|45183000000 / N/A|Reported/direct component debt per core provenance; no new sums proposed.|None|
|XOM|2026-09-30|N/A / N/A|Current debt + LT debt and lease obligation $34.250B; mixed debt/lease definition not comparable; predecessor rejected.|revenue, netIncome, fcf, grossMargin, operatingMargin, netMargin, fcfMargin|

## Independently corroborated partial borrowing basis (not generic total debt)
AAPL Sep26 2026, 10-K accession 0000320193-26-000026: SEC consolidated raw XBRL CommercialPaper $1.997B, LongTermDebtCurrent $9.906B, LongTermDebtNoncurrent $68.208B. Source https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926_htm.xml ; captured same annual results exhibit confirms separate balance-sheet lines https://www.sec.gov/Archives/edgar/data/320193/000032019326000024/a8-kex991q4202609262026.htm ; sum $80.111B excludes separate $1.456B finance lease liability. No generic debt/netcash/D:E override.
JNJ Sep27 2026 https://www.sec.gov/Archives/edgar/data/200406/000020040626000197/jnj-20260927_htm.xml and corresponding _lab.xml: ShortTermBorrowings $8.852B, LongTermDebtNoncurrent $35.799B; labels confirm short-term debt and long-term debt excluding current maturities. $44.651B component sum lacks independently verified exhaustive definition/presentation; withhold.
XOM successor Sep30 2026 https://www.sec.gov/Archives/edgar/data/2115436/000211543626000020/xom-20260930_htm.xml and corresponding _lab.xml: DebtCurrent $4.523B, LongTermDebtAndCapitalLeaseObligations $29.727B; $34.250B mixed component sum not generic total, predecessor not spliced.
META/PFE current Q3 XBRL YTD comparative revenue operands have explicit decimals -6, but annual precision source not in capture. META TTM $241.606B vs cumulative $241.605B; PFE $63.625B vs $63.624B; PFE gross profit $46.685B vs $46.684B. No automatic rounding override absent annual source. NEE prior March stale TTM net income $8.183B vs $8.184B. Preserve N/A.
Negative FCF/margins are legitimate: AMZN TTM FCF -$46.892B and FCF margin -5.8802%; RIVN TTM FCF -$4.192B, operating margin -52.9475%, net margin -45.8796%, FCF margin -64.6914%. SBUX equity -$7.669B, D/E withheld. These are not data errors.
