"""Display-only Finnhub valuation adapter; called after existing auth/vault resolution."""
import datetime as dt
import math
from finnhub import provider, cached, TICKER


def positive(value):
    return value if type(value) in (float, int) and math.isfinite(value) and value > 0 else None


def forward_eps(raw, ticker, today):
    """Sum four consecutive future fiscal-quarter EPS consensus estimates (not FY+1)."""
    if not isinstance(raw, dict) or raw.get('symbol') != ticker or raw.get('freq') != 'quarterly':
        return None
    rows = raw.get('data')
    if not isinstance(rows, list):
        return None
    dates = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        try:
            day = dt.date.fromisoformat(row.get('period', ''))
        except (ValueError, TypeError):
            continue
        if day <= today:
            continue
        if day in dates:
            return None
        eps, analysts = row.get('epsAvg'), row.get('numberAnalysts')
        dates[day] = eps if type(eps) in (int, float) and math.isfinite(eps) and type(analysts) is int and analysts > 0 else None
    periods = sorted(dates)[:4]
    if len(periods) != 4 or not 1 <= (periods[0]-today).days <= 110:
        return None
    if any(not 70 <= (b-a).days <= 110 for a,b in zip(periods, periods[1:])):
        return None
    values = [dates[day] for day in periods]
    if any(v is None for v in values):
        return None
    return positive(sum(values))


def fundamentals(data, uid):
    scope, api = provider(data, uid)
    ticker = data.get('target')
    if not isinstance(ticker, str) or not TICKER.fullmatch(ticker):
        raise ValueError('Invalid stock symbol.')

    class Incomplete(Exception):
        pass

    def load():
        result = dict(ticker=ticker, source='Finnhub', marketCapUsd=None, peTtm=None,
                      peBasis=None, forwardEps=None)
        # Never pass through provider payloads/errors or key material.
        def fetch(path, params):
            try:
                raw = api(path, params)
                return raw if isinstance(raw, dict) else {}
            except RuntimeError:
                return {}
        profile = fetch('/stock/profile2', {'symbol':ticker})
        usd = profile.get('ticker') == ticker and profile.get('currency') == 'USD'
        cap = positive(profile.get('marketCapitalization'))
        if usd and cap is not None:
            result['marketCapUsd'] = positive(cap * 1_000_000)
        raw = fetch('/stock/metric', {'symbol':ticker, 'metric':'all'})
        metric = raw.get('metric')
        metric_symbol = raw.get('symbol')
        if metric_symbol == ticker and isinstance(metric, dict):
            # Do not replace explicit nonpositive earnings with another definition.
            for field in ('peTTM', 'peExclExtraTTM', 'peBasicExclExtraTTM'):
                if metric.get(field) is not None:
                    result['peTtm'] = positive(metric[field])
                    if result['peTtm'] is not None:
                        result['peBasis'] = field
                    break
        # Only compare EPS with the USD selected-stock quote for US/USD profiles.
        # Estimates may not be included in the user's existing Finnhub plan.
        if usd and profile.get('country') == 'US':
            # Profile shares are in millions. Keep the ratio and EPS definitions aligned.
            shares = positive(profile.get('shareOutstanding'))
            if shares is not None:
                result['sharesOutstanding'] = positive(shares * 1_000_000)
            eps_key = {'peTTM': 'epsTTM', 'peExclExtraTTM': 'epsExclExtraItemsTTM',
                       'peBasicExclExtraTTM': 'epsBasicExclExtraItemsTTM'}.get(result['peBasis'])
            if eps_key:
                result['epsTtm'] = positive(metric.get(eps_key))
            raw = fetch('/stock/eps-estimate', {'symbol':ticker, 'freq':'quarterly'})
            result['forwardEps'] = forward_eps(raw, ticker, dt.datetime.now(dt.timezone.utc).date())
        # Keep partial snapshots out of the shared 30-minute success cache.
        if (profile.get('ticker') != ticker or not profile.get('currency')
                or (usd and result['marketCapUsd'] is None)
                or not isinstance(metric, dict) or not metric
                or metric_symbol != ticker):
            raise Incomplete(result)
        return result

    try:
        return cached(scope+('valuation-v3',ticker), 1800, load)
    except Incomplete as partial:
        return dict(partial.args[0], retryable=True)
