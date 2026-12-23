"""Review-only reference quote contract for both Claude research backends.

No network, keys, routes or deploy logic. Wire into the verified serving source
before advertising referenceQuoteVersion=1. See integrations/README.md.
"""
import datetime as dt
import json
import math
import re

VERSION = 1
SOURCES = {'Finnhub stock quote', 'Finnhub stock trade', 'Alpaca SIP',
           'Alpaca IEX (single exchange)'}

def validate_reference(raw, ticker, now, market_session, last_close=None, session_open=None):
    """Validate a client-acquired price using server time/calendar (aware UTC)."""
    if not isinstance(raw, dict) or raw.get('symbol') != ticker:
        raise ValueError('Reference ticker mismatch')
    price = raw.get('price')
    if type(price) not in (int, float) or not 0 < price < 1e9 or not math.isfinite(price):
        raise ValueError('Invalid reference price')
    source, stamp = raw.get('source'), raw.get('asOf')
    if not isinstance(source, str) or source not in SOURCES or not isinstance(stamp, str) or not re.fullmatch(
            r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z', stamp):
        raise ValueError('Invalid reference provenance')
    trade = dt.datetime.fromisoformat(stamp.replace('Z', '+00:00'))
    age = (now - trade).total_seconds()
    if age < 0 or market_session not in ('regular', 'premarket', 'afterhours', 'closed'):
        raise ValueError('Invalid reference time/session')
    session = 'regular' if market_session == 'regular' else 'last-reported'
    if raw.get('session') != session:
        raise ValueError('Reference session changed')
    if session == 'regular':
        if session_open is None or trade < session_open or age > 120:
            raise ValueError('Stale regular-session reference')
    elif age > 120 and (last_close is None or trade < last_close-dt.timedelta(minutes=15)):
        raise ValueError('Stale last-reported reference')
    return dict(symbol=ticker, price=price, asOf=stamp, source=source, session=session)

def prompt_instruction(reference):
    # Only validated fields, no credentials or local technical outputs.
    return (
        '\nAUTHORITATIVE REQUEST REFERENCE (USD): ' +
        json.dumps(reference, ensure_ascii=True, separators=(',', ':'), allow_nan=False) +
        '\nUse this exact price and timestamp for all spot-dependent estimates, '
        'strike geometry, price distances and market commentary. Other search quotes '
        'are historical evidence only; do not replace the supplied reference. '
        'Return referencePrice and referenceAsOf at the top level of the report '
        'exactly as supplied, and use the same strike reference. Retain existing '
        'source/evidence requirements, research methodology and search/token limits. '
        'Do not make any extra search solely to obtain a spot quote. '
        'If evidence is insufficient, state uncertainty; do not invent levels.\n'
    )

def model_reference_matches(raw_report, reference):
    """Check original model output before the existing report normalizer."""
    if not isinstance(raw_report, dict):
        return False
    price = raw_report.get('referencePrice')
    strikes = raw_report.get('strikeLevels')
    if isinstance(strikes, dict) and 'referencePrice' in strikes:
        strike_price = strikes['referencePrice']
        if type(strike_price) not in (int, float) or strike_price != reference['price']:
            return False
    return (type(price) in (int, float) and price == reference['price']
            and raw_report.get('referenceAsOf') == reference['asOf'])

def verified_response(raw_report, report, reference):
    """Never relabel mismatched model output as synchronized.

    Caller must use the supplied reference in the actual existing normalizer
    (not overwrite an independently chosen quote after normalizing strikes).
    """
    if not model_reference_matches(raw_report, reference):
        raise ValueError('Claude did not use the required reference')
    q = report.get('quote')
    if not isinstance(q, dict) or q.get('price') != reference['price'] or q.get('asOf') != reference['asOf']:
        raise ValueError('Normalized report reference mismatch')
    strikes = report.get('strikeLevels')
    if isinstance(strikes, dict) and strikes.get('referencePrice') not in (None, reference['price']):
        raise ValueError('Normalized strike reference mismatch')
    return {'referenceStatus': 'verified', 'referenceQuote': reference}
