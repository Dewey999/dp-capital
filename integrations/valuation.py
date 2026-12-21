"""Authenticated Finnhub route adapter for US stocks."""
import math


def number(value):
    return value if type(value) in (float, int) and math.isfinite(value) else None


def fetch_valuation(data, uid, finn, cached, scope, ticker_pattern):
    """Pass the authenticated user's bound Finnhub client and cache scope."""
    ticker = data.get('target')
    if not uid or not isinstance(ticker, str) or not ticker_pattern.fullmatch(ticker):
        raise ValueError('Select a valid ticker.')

    def load():
        raw = finn('/stock/metric', {'symbol': ticker, 'metric': 'all'})
        if raw.get('symbol') != ticker or not isinstance(raw.get('metric'), dict):
            raise ValueError('Unexpected fundamentals response.')
        metrics = raw['metric']
        cap = number(metrics.get('marketCapitalization'))  # USD millions
        return {
            'ticker': ticker,
            'marketCapUSD': number(cap * 1e6) if cap and cap > 0 else None,
            'peTTM': number(metrics.get('peTTM')),
            'forwardPE': number(metrics.get('forwardPE')),
        }

    return cached(scope + ('valuation-v1', uid, ticker), 3600, load)
