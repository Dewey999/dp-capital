# V5.2 strike candidate protocol

Freeze against 8b11d42f5a1ed789fa1dae5cac82519a4625ca30. Single candidate, no parameter search. Dated targets 1/.65/.35 with bands [.8,1.3], [.5,.85], [.25,.5]. Scale the existing dated edge buffer down by one third. Preserve separation and matched evidence priority. Prefer target proximity over the half-move penalty, retaining the warning. Blank DTE unchanged.

Compare SPY, NVDA, TSLA and COIN Mondays in 2024–25 with 250 completed sessions from Yahoo Finance daily OHLCV (2023–25). Use close basis, exchange-valid 1/4/7/11/14/30 calendar days, strict history checks, exact expiration close and identical structural pools. Report paired mean absolute distance as percent of spot, expiration closes strictly beyond the reference, structural share and availability. Overlapping horizons and repeated symbols are descriptive. No assignment, premium, return or live-feed inference. No 2027 data. Do not publish raw bars.

## Offline comparison

Run node scripts/compare-strikes.cjs DIRECTORY from the repository root in a full checkout. Each SYMBOL.json is the unmodified response from https://query1.finance.yahoo.com/v8/finance/chart/SYMBOL?period1=1672531200&period2=1767225600&interval=1d. Use split-adjusted OHLC prices, excluding dividends. This is a selector replay with the shared structural pool and volatility distribution. The history checks excluded 215 symbol Mondays for unverified discontinuities. No option quotes, income, assignment, slippage or independent verification of corporate actions. The comparison is retrospective and was designed after seeing the NVDA example.

The following paired results list V5.1 first and V5.2 second. All rows had both references. Columns are group, eligible references, paired references, availability counts, mean distance in percent, percent closing beyond the reference and percent with structural evidence. Index 0 is conservative, 1 balanced and 2 aggressive.

```
put0 964 964 964/964 7.75/5.12 7.6/15.4 86.4/79.6
SPY 3252 3252 3252/3252 2.33/1.53 18.2/26.8 64.8/57.9
DTE1 1014 1014 1014/1014 1.74/1.13 17.7/25.6 56.9/38.7
all 5784 5784 5784/5784 5.19/3.39 18.7/27.3 70.7/62.6
put1 964 964 964/964 5.04/3.26 15.6/23.4 83.2/69.6
put2 964 964 964/964 2.91/1.80 24.7/29.3 79.4/61.5
call0 964 964 964/964 7.60/5.08 8.6/19.6 49.1/50.8
call1 964 964 964/964 5.01/3.28 20.0/31.8 55.8/54.0
call2 964 964 964/964 2.81/1.78 36.0/44.5 70.4/59.9
DTE4 984 984 984/984 3.47/2.25 20.7/28.4 73.7/59.2
DTE11 978 978 978/978 5.70/3.74 21.3/29.4 75.6/69.8
DTE14 930 930 930/930 6.50/4.20 18.0/27.3 74.4/70.9
DTE30 954 954 954/954 9.40/6.20 16.4/25.8 69.3/72.0
DTE7 924 924 924/924 4.60/2.97 18.4/27.5 75.3/66.6
NVDA 1116 1116 1116/1116 8.31/5.44 17.2/26.5 73.7/61.4
TSLA 1308 1308 1308/1308 9.08/5.91 20.6/28.4 81.4/73.4
COIN 108 108 108/108 11.73/7.55 29.6/39.8 89.8/85.2
```

Closes beyond the strike increased for each tier and side. The largest increase was for balanced calls, from 20.0% to 31.8%. The tighter bands also increased reliance on volatility estimates. SPY contributed over half the sample. COIN had just 18 eligible symbol-date-horizon observations. Treat this as evidence of closer placement and increased exposure only.
