"""Optional intraday route extension. Install beside the existing market.py."""
import datetime as dt
from zoneinfo import ZoneInfo


def fetch_week(data, uid):
    from market import provider, TICKER, cached, valid_intraday_bars
    symbol = data.get('target')
    if not isinstance(symbol, str) or not TICKER.fullmatch(symbol):
        raise ValueError('Select a valid ticker.')
    scope, alp, _, feed = provider(data, uid)
    ny = ZoneInfo('America/New_York')
    now = dt.datetime.now(dt.timezone.utc)
    day = now.astimezone(ny).date()
    start = dt.datetime.combine(day - dt.timedelta(days=12), dt.time(), ny)

    def load():
        raw = alp('/stocks/' + symbol + '/bars', {
            'timeframe': '30Min', 'start': start.isoformat(), 'end': now.isoformat(),
            'adjustment': 'split', 'feed': feed, 'limit': 1000, 'sort': 'asc',
        })
        if not isinstance(raw, dict) or raw.get('symbol') != symbol:
            raise RuntimeError('Unexpected weekly symbol.')
        # Existing validator rejects paginated responses and unfinished bars.
        return valid_intraday_bars(raw, start, now, 30)

    rows = cached(scope + ('week-v1', symbol, day.isoformat(), int(now.timestamp()) // 1800), 60, load)
    return {'ticker': symbol, 'intervalMinutes': 30, 'adjustment': 'split',
            'feed': feed, 'chartVersion': 'week-v1', 'bars': rows}
