"""Offline, hash-gated install of synchronized Claude reference support.

Only accepts the reconstructed, approved 5.6 research.py. No API calls,
provider credentials, route edits or deployment. Run on an exported copy.
"""
import argparse
import hashlib
import re
from pathlib import Path

HERE=Path(__file__).resolve().parent
BASE_SHA256='fc12867b353e53c59f6b67ad29323379e0e495f419e06fe72acb49578fd2f7ff'
CALENDAR_SHA256='6d0b3ed2182bfa254c3ed9ebcaa726f694cda74001b8eca169c527ed1e6a7e25'

def once(src,old,new):
    if src.count(old)!=1:raise ValueError('Reviewed source anchor missing or ambiguous.')
    return src.replace(old,new,1)

def calendar_module(path):
    """Generate server market hours from the exact reviewed frontend schedule."""
    data=Path(path).read_bytes()
    if hashlib.sha256(data).hexdigest()!=CALENDAR_SHA256:raise ValueError('Unreviewed exchange calendar; stop and review.')
    src=data.decode('utf-8')
    def dates(name):
        match=re.search(r'const '+name+r'=new Set\(\[([^\]]*)\]\);',src)
        if not match:raise ValueError('Exchange calendar source not recognized.')
        values=re.findall(r"'(\d{4}-\d{2}-\d{2})'",match.group(1))
        if not values:raise ValueError('Empty exchange calendar.')
        return tuple(values)
    coverage=re.search(r"day<'(\d{4}-\d{2}-\d{2})'\|\|day>'(\d{4}-\d{2}-\d{2})'",src)
    if not coverage:raise ValueError('Exchange calendar coverage not recognized.')
    return f'''# Generated from the reviewed dashboard NYSE calendar; no market data or holdout.
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo
NY=ZoneInfo('America/New_York')
HOLIDAYS=frozenset({dates('holidays')!r})
EARLY=frozenset({dates('early')!r})
START,END={coverage.groups()!r}
def hours(day):
    key=day.isoformat()
    if not START<=key<=END:raise ValueError('Exchange calendar coverage unavailable.')
    if day.weekday()>=5 or key in HOLIDAYS:return None
    return (datetime.combine(day,time(9,30),NY).astimezone(timezone.utc),
            datetime.combine(day,time(13 if key in EARLY else 16),NY).astimezone(timezone.utc))
def reference_session(now):
    day=now.astimezone(NY).date()
    today=hours(day)
    state='closed' if today is None else 'premarket' if now<today[0] else 'regular' if now<today[1] else 'afterhours'
    if state=='regular':return state,None,today[0]
    for offset in range(8):
        prior=hours(day-timedelta(days=offset))
        if prior and prior[1]<=now:return state,prior[1],None
    raise ValueError('Latest completed exchange session unavailable.')
'''

def apply(path,calendar):
    path=Path(path)
    original=path.read_bytes()
    if hashlib.sha256(original).hexdigest()!=BASE_SHA256:
        raise ValueError('Unreviewed serving research.py; stop and verify exact source.')
    src=original.decode('utf-8')
    src=once(src,'from urllib.parse import urlsplit','from urllib.parse import urlsplit\nfrom claude_reference_quote import validate_reference, prompt_instruction, model_reference_matches, verified_response\nfrom claude_reference_calendar import reference_session')
    # Leave legacy PROMPT exactly intact; choose only the synchronized variant.
    block="""def synchronized_prompt(reference):
    prompt=PROMPT.replace('You receive only the ticker, research date and optional calendar DTE/target date, never dashboard quotes, candles, indicators, levels or user data.', 'You receive ticker, research date, optional calendar DTE/target date and one timestamped provider price. Never receive dashboard candles, indicators, levels or user data.')
    prompt=prompt.replace('Use only independently sourced observations, not agreement with another engine.', 'Use independently sourced observations for structure, not agreement with another engine; the supplied provider price anchors spot-dependent calculations.')
    prompt=prompt.replace('historical daily OHLCV and reference quote', 'historical daily OHLCV')
    prompt=prompt.replace('(c) if the reference quote is materially conflicting, target the exact listing and timestamp;', '(c) if historical price evidence conflicts, verify the exact listing and timestamp within the existing search budget; never replace the supplied spot;')
    prompt=prompt.replace('Prefer the freshest valid observation and explicitly describe conflicting evidence.', 'Use the supplied reference for all spot-dependent calculations; other independently retrieved observations are historical or corroborating evidence and may conflict.')
    prompt=prompt.replace('OUTPUT: Search first, then one compact JSON object only, in this order: ', prompt_instruction(reference)+'OUTPUT: Search first, then one compact JSON object only, in this order: referencePrice (number), referenceAsOf (exact timestamp), ')
    prompt=prompt.replace('strikeLevels {put:', 'strikeLevels {referencePrice:number,put:')
    return prompt

"""
    src=once(src,'def safe_url(u):',block+'def safe_url(u):')
    src=once(src,'def parse_response(r):','def parse_response(r,reference=None):')
    src=once(src,"    if not isinstance(report,dict):return partial('Claude returned an invalid report format.')","""    if not isinstance(report,dict):return partial('Claude returned an invalid report format.')
    if reference is not None:
        # Check raw model output before the parser discards model metadata.
        if not model_reference_matches(report,reference):
            return partial('Claude returned an inconsistent reference price; price findings withheld.')
""".rstrip())
    src=once(src,"    out['_strikeLevels']=report.get('strikeLevels')","""    out['_strikeLevels']=report.get('strikeLevels')
    if reference is not None:
        out['_referenceEcho']={'referencePrice':report.get('referencePrice'),'referenceAsOf':report.get('referenceAsOf'),'strikeLevels':report.get('strikeLevels')}
""".rstrip())
    src=once(src,'def finalize_report(report,context,today):','def finalize_report(report,context,today,reference=None):')
    src=once(src,"    report['quote']=quote\n    spot=quote['price'] if quote else None","""    if reference is not None:
        # Preserve cited web quotes as evidence, not as the normalization basis.
        report['webQuoteEvidence']=candidates
        quote={'price':reference['price'],'asOf':reference['asOf'],'source':reference['source'],
               'description':'Request-time provider quote ('+reference['session']+')'}
    report['quote']=quote
    spot=quote['price'] if quote else None""")
    # Use full precision authoritative spot for strike geometry, while existing
    # strike estimates themselves must still be valid cent-denominated prices.
    src=once(src,"    spot=strike_number(quote.get('price')) if isinstance(quote,dict) else None","    spot=quote['price'] if isinstance(quote,dict) and quote.get('source') and finite(quote.get('price')) else strike_number(quote.get('price')) if isinstance(quote,dict) else None")
    src=once(src,"    model_spot=strike_number(raw.get('referencePrice'))","    model_spot=spot if isinstance(quote,dict) and quote.get('source') else strike_number(raw.get('referencePrice'))")
    src=once(src,"    return {'connected':True,'model':model}","    return {'connected':True,'model':model,'referenceQuoteVersion':1}")
    src=once(src,"    # Strict allowlist: no local analysis, quotes, candles, account data or arbitrary user text.","    # Strict allowlist: only the validated reference quote, no local analysis, candles, account data or arbitrary user text.")
    src=once(src,"    payload=json.dumps(context,separators=(',',':'))","""    reference=None
    if 'referenceQuote' in data:
        reference_now=datetime.now(timezone.utc)
        market_session,last_close,session_open=reference_session(reference_now)
        reference=validate_reference(data['referenceQuote'],context['ticker'],reference_now,market_session,last_close,session_open)
    payload=json.dumps(context,separators=(',',':'))""")
    src=once(src,"'system':PROMPT+'\\nCurrent New York date: '","'system':(synchronized_prompt(reference) if reference is not None else PROMPT)+'\\nCurrent New York date: '")
    src=once(src,"        report=finalize_report(parse_response(r),context,today)","""        parsed=parse_response(r,reference)
        echo=parsed.pop('_referenceEcho',None)
        if reference is not None and not model_reference_matches(echo,reference):
            # Preserve source-only partial report and usage, but never claim synchronized.
            # Existing browser rejects unverified reference and does not save it.
            report=parsed
            reference_meta={'referenceStatus':'mismatch'}
        else:
            report=finalize_report(parsed,context,today,reference)
            reference_meta=verified_response(echo,report,reference) if reference is not None else {}""")
    src=once(src,"return {'report':report,'model':model,'asOf':","return {**reference_meta,'report':report,'model':model,'asOf':")
    # All three files are compiled before writing. Refuse overwriting existing
    # modules in the exported bundle, so no concurrent backend work is lost.
    helper=(HERE/'claude_reference_quote.py').read_text()
    cal=calendar_module(calendar)
    additions={'claude_reference_quote.py':helper,'claude_reference_calendar.py':cal}
    for name,content in additions.items():
        if (path.parent/name).exists():raise ValueError('Existing reference module; stop and review.')
        compile(content,name,'exec')
    compile(src,str(path),'exec')
    for name,content in additions.items():(path.parent/name).write_text(content)
    path.write_bytes(src.encode('utf-8'))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('research_py',type=Path);p.add_argument('exchange_calendar_js',type=Path)
    a=p.parse_args();apply(a.research_py,a.exchange_calendar_js)
    print('Reference synchronization patched offline; no deployment performed.')
