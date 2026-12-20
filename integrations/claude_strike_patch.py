"""Apply only the reviewed Claude research.py strike schema change, offline.

Usage: python integrations/claude_strike_patch.py /path/to/research.py
The input must match the archived pre-Grok Claude source exactly. This script
does not access credentials, call APIs, deploy, or update any other files.
"""
import argparse
import hashlib
from pathlib import Path

BASE_SHA256 = '077c7b0adbb67912a45eea11723d010f9acc8d61818d454a34e4b2e7945cefd6'

PROMPT_ADDITION = (
    'STRIKE LEVELS: For a nonblank DTE and targetDate, independently estimate '
    'three cash-secured put and three covered-call price references for that '
    'exact expiration using ONLY the evidence already researched, without '
    'additional web searches for strikes. Consider daily price structure, '
    'volatility and known catalysts through targetDate. These are price '
    'estimates, not recommendations, verified listed contracts or probabilities. '
    'On each side use conservative (furthest OTM), balanced, aggressive '
    '(closest OTM), strictly distinct prices below the quote for puts and '
    'above the quote for calls. Use the same sourced USD quote basis; '
    'omit unsupported prices, and never invent missing evidence. With no '
    'DTE, no reliable quote or insufficient evidence, omit strikeLevels.\n'
)
SCHEMA = (
    'strikeLevels (optional {expiration:YYYY-MM-DD,dte,referencePrice,'
    'put:{conservative,balanced,aggressive},call:{conservative,balanced,aggressive}}; '
    'prices are positive USD numbers to at most two decimals, omit unavailable '
    'keys; expiration must equal targetDate), '
)

HELPER = '''def finalize_strikes(raw,context,quote,partial):
    # Independent model output only; never fill missing tiers from local analysis.
    if partial or not isinstance(raw,dict) or not quote or not context.get('dte'):
        return None
    dte=context['dte']; expiry=context.get('targetDate'); spot=quote['price']
    if (not expiry or type(raw.get('dte')) is not int or raw['dte']!=dte
        or raw.get('expiration')!=expiry or not finite(raw.get('referencePrice'))
        or raw['referencePrice']!=spot):
        return None
    tiers=('conservative','balanced','aggressive')
    out={'expiration':expiry,'dte':dte}
    for side in ('put','call'):
        source=raw.get(side)
        values={}
        if isinstance(source,dict):
            for tier in tiers:
                v=source.get(tier)
                if (finite(v) and 0<v<1e9 and v==round(v,2)
                    and (v<spot if side=='put' else v>spot)):
                    values[tier]=v
        invalid=set()
        for i,tier in enumerate(tiers):
            for later in tiers[i+1:]:
                if tier in values and later in values and (values[tier]>=values[later] if side=='put' else values[tier]<=values[later]):
                    invalid.update((tier,later))
        out[side]={t:v for t,v in values.items() if t not in invalid}
    return out

'''

def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError('Reviewed patch anchor missing or ambiguous.')
    return source.replace(old, new, 1)

def apply(path):
    original = path.read_bytes()
    if hashlib.sha256(original).hexdigest() != BASE_SHA256:
        raise ValueError('Unreviewed Claude source; stop and inspect serving revision.')
    source = original.decode('utf-8')
    source = replace_once(source, 'OUTPUT: Search first', PROMPT_ADDITION+'OUTPUT: Search first')
    source = replace_once(source, 'timeframe:daily}), headline,', 'timeframe:daily}), '+SCHEMA+'headline,')
    source = replace_once(source, "    out['displayLevels']=[]", "    out['_strikeLevels']=report.get('strikeLevels')\n    out['displayLevels']=[]")
    source = replace_once(source, 'def finalize_report(report,context,today):', HELPER+'def finalize_report(report,context,today):')
    source = replace_once(source, "    if not context.get('dte'):report['expiration']=''", """    strikes=finalize_strikes(report.pop('_strikeLevels',None),context,quote,report.get('partial'))
    if strikes is not None:report['strikeLevels']=strikes
    if not context.get('dte'):report['expiration']=''""")
    # Ensure selected client expiration still matches the original server-derived
    # context if a request crosses midnight. Do not change existing report handling.
    source = replace_once(source, "    today=ny_day(); context={'ticker':context['ticker']", "    selected_expiration=context.get('expiration')\n    today=ny_day(); context={'ticker':context['ticker']")
    source = replace_once(source, '        usage=r.get(\'usage\');', "        if selected_expiration!=context.get('targetDate'):report.pop('strikeLevels',None)\n        usage=r.get('usage');")
    compile(source, str(path), 'exec')
    path.write_text(source, encoding='utf-8')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('research_py', type=Path)
    args = parser.parse_args()
    apply(args.research_py)
    print('Claude research strike schema patch applied; no deployment performed.')
