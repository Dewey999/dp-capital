# Exact adverse concurrent-prefix qualification: complete numerical table

32/32 attempts valid; 8 complete matched page blocks. All attempts retained, no latency-based exclusions. Failed attempts: []

Medians/tails use complete blocks; block is the inference unit. Pooled cold event p95 is nearest rank, p99 withheld (24 events per arm). Startup per-arm n=8, no p95/p99 claim. Paired bootstrap resamples complete blocks, 12,000 draws, seed 2026122451; intervals exploratory, not multiplicity-adjusted or formal noninferiority tests. `p4copy` is byte-identical P4, not separate code. Same-runtime variation is observed directly, not subtracted as noise.

## Headline timing (ms)
|Endpoint|Main|P3|P4|P4-copy|P4−P3 paired median [95% CI]|P4−main paired|Copy−P4 same-byte paired|
|---|---:|---:|---:|---:|---:|---:|---:|
|Dashboard-ready|732.55|920.65|705.10|936.25|-152.35 [-705.20, 190.30]|49.55 [-461.90, 343.00]|183.65 [-248.70, 403.30]|
|Alpaca-ready|1,198.40|1,437.90|1,070.55|1,210.80|-170.40 [-932.80, 2.60]|-33.10 [-359.90, 485.60]|115.40 [-448.50, 524.80]|
|Cold page median of 3|294.30|273.90|292.60|353.40|17.45 [-104.20, 52.80]|-10.25 [-66.00, 32.60]|45.00 [-66.70, 147.90]|
|Cold 1 TEST|433.95|405.70|300.85|427.20|-73.10 [-252.70, -39.50]|-153.15 [-204.70, -23.40]|119.65 [-76.40, 193.30]|
|Cold 2 ABCD|289.60|273.90|299.60|353.40|-4.15 [-177.70, 52.80]|-32.25 [-66.00, 51.10]|42.90 [-66.70, 173.90]|
|Cold 3 WXYZ|272.20|248.50|290.70|253.35|52.00 [11.40, 102.00]|25.05 [-20.30, 105.70]|-40.05 [-134.60, 22.30]|

|Pooled cold (3 per page, n=24)|Main|P3|P4|P4-copy|
|---|---:|---:|---:|---:|
|median|300.05|286.55|296.50|300.90|
|p95|630.20|557.10|426.60|857.50|
|min|248.80|213.00|228.30|214.30|
|max|631.30|673.30|569.50|1,056.90|

Pooled cold p95 difference, block-resampled P4−P3: -130.50 [-300.30, 117.50]; P4−main: -203.60 [-248.10, 128.10]; same-byte copy−P4: 430.90 [-120.60, 683.90].

|Per-page endpoint min–max (ms)|Main|P3|P4|P4-copy|
|---|---:|---:|---:|---:|
|Dashboard-ready|384.80–1,578.00|714.60–1,446.10|460.10–1,242.50|453.30–1,151.30|
|Alpaca-ready|769.90–2,133.40|955.40–2,257.70|815.00–1,877.30|895.40–1,775.50|
|Cold page median of 3|283.70–416.50|236.60–431.10|257.60–350.50|222.70–857.50|

## Independent balanced campaigns (descriptive median ms)
|Campaign/endpoint|Main|P3|P4|Copy|P4−P3 paired|Copy−P4 paired|
|---|---:|---:|---:|---:|---:|---:|
|1, Dashboard-ready|807.00|807.40|647.95|979.35|-152.35|183.65|
|1, Alpaca-ready|1,219.05|1,189.00|905.00|1,311.10|-170.40|206.55|
|1, Cold page median of 3|310.05|268.30|310.50|270.10|29.25|-50.00|
|2, Dashboard-ready|701.35|1,054.90|766.70|765.55|-237.90|35.60|
|2, Alpaca-ready|1,127.60|1,602.80|1,136.70|1,112.75|-348.55|38.20|
|2, Cold page median of 3|288.20|340.75|282.05|394.40|-37.50|117.95|

## Startup/cold stage diagnostics (median elapsed ms, or count as labeled)
Stage elapsed includes browser/fixture callback scheduling, not actual provider RTT or pure CPU. `market-start` is the SPY verification fetch, not cold selected history. `times.*` readiness observes mutations, so event loop delivery matters. The retained forced-GC wall measurement includes CDP command overhead, not a production GC pause. CDP time counters are seconds converted to ms.

|Stage|Main|P3|P4|P4-copy|
|---|---:|---:|---:|---:|
|Navigation → Vault fetch start|627.95|793.25|547.50|808.55|
|Vault fetch start → Alpaca market fetch start|268.05|361.50|318.30|315.65|
|Alpaca market fetch start → ready observation|185.85|265.55|184.25|182.90|
|Alpaca market start − first Finnhub fetch start|0.10|0.10|0.15|0.10|
|Claude check start − Alpaca market start|0.00|0.00|0.00|0.05|
|Startup CDP task elapsed|911.85|1,144.05|900.57|837.45|
|Startup CDP script elapsed|181.67|188.98|183.66|181.82|
|Startup CDP layout elapsed|112.53|193.27|108.56|116.95|
|Startup CDP style recalc elapsed|81.17|96.51|103.07|88.80|
|Forced GC command wall elapsed|72.99|99.00|63.79|84.71|
|Cold-prefix CDP task elapsed incl. explicit pre-selection GC|1,031.00|920.03|973.25|1,175.54|
|Cold-prefix CDP script elapsed incl. explicit pre-selection GC|205.20|186.84|176.25|171.98|
|Cold-prefix CDP layout elapsed incl. explicit pre-selection GC|162.29|186.99|139.97|197.95|
|Combined startup + cold longtask count|8.50|7.50|8.00|8.00|
|Combined largest longtask elapsed|156.50|161.00|102.00|132.50|
|Combined startup + cold LoAF count|11.50|12.00|10.50|11.50|
|Combined largest LoAF elapsed|211.20|388.00|212.30|351.95|

## Functional/request and host evidence
Every page passed the original prefix witness, exact three selected history and quote calls, zero emitted stream batches, no uncaught page errors and no paid research route. The original fixture gives all three selected symbols identical synthetic bar/quote values, so this timing assertion does not alone prove distinct issuer provenance. The separate earlier distinct-symbol history/quote checks remain authoritative for isolation.
- main: {'claude-connect': [1, 1], 'finn-crypto': [2, 2], 'finn-quotes': [2, 2], 'market': [1, 1], 'vault-status': [1, 1]}
- p3: {'claude-connect': [1, 1], 'finn-crypto': [2, 2], 'finn-quotes': [2, 2], 'market': [1, 1], 'vault-status': [1, 1]}
- p4: {'claude-connect': [1, 1], 'finn-crypto': [2, 2], 'finn-quotes': [2, 2], 'market': [1, 1], 'vault-status': [1, 1]}
- p4copy: {'claude-connect': [1, 1], 'finn-crypto': [2, 2], 'finn-quotes': [2, 2], 'market': [1, 1], 'vault-status': [1, 1]}

Host pressure fields available: {'cpu': 0, 'mem': 0, 'cpuPressure': 0, 'memoryPressure': 0} / 32 attempts. Namespace-restricted cgroup counters may be unavailable; do not imply OS scheduling/GC attribution from missing evidence. CDP counters and observed A/A variation remain descriptive.
