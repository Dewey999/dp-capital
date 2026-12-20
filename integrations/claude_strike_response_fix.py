"""Offline, hash-gated correction to the first Claude strike schema release."""
import argparse, hashlib
from pathlib import Path

BASE_SHA256='278b7b71fb8841b58408c88bbda098fa25ed1d0ba37340adeb56a302ec5c7fcb'
STRIKE_PROMPT="""STRIKE LEVELS: For nonblank DTE and targetDate, provide six independent USD strike price estimates for that exact requested expiration, using price structure, volatility and known catalysts from the existing research. Do not make additional web searches specifically for strikes. Put conservative is furthest below price, balanced next, aggressive closest; call conservative is furthest above price, balanced next, aggressive closest. Always include the strikeLevels JSON object with both sides and all six keys, even when confirmation is limited. Return reasonable evidence-based estimates; use JSON null only for a genuinely unavailable price. These are estimates, not verified listed contracts, calibrated probabilities or trade recommendations. Never invent evidence. Do not repeat DTE or target date inside strikeLevels; the request already fixes the horizon. If DTE is blank, omit strikeLevels.
"""
SCHEMA='strikeLevels {put:{conservative:number|null,balanced:number|null,aggressive:number|null},call:{conservative:number|null,balanced:number|null,aggressive:number|null}}, '
HELPER='''def strike_number(value):
    # Accept the common price-only response variants without guessing or rounding.
    if isinstance(value,dict):value=value.get('price')
    if isinstance(value,str):
        match=re.fullmatch(r'\\$?([0-9]{1,9}(?:\\.[0-9]{1,2})?)',value.strip())
        if not match:return None
        value=float(match.group(1))
    return value if finite(value) and 0<value<1e9 and value==round(value,2) else None

def finalize_strikes(raw,context,quote,partial):
    dte=context.get('dte');expiry=context.get('targetDate')
    if not dte or not expiry:return None
    out={'expiration':expiry,'dte':dte,'version':2,'status':'unavailable','put':{},'call':{}}
    if partial or not isinstance(raw,dict):
        out['status']='partial-report' if partial else 'not-returned'
        return out
    # The request fixes the expiry. An explicitly contradictory echo is still rejected.
    if (raw.get('dte') is not None and str(raw['dte'])!=str(dte)) or (raw.get('expiration') is not None and raw['expiration']!=expiry):
        out['status']='horizon-mismatch'
        return out
    spot=strike_number(quote.get('price')) if isinstance(quote,dict) else None
    model_spot=strike_number(raw.get('referencePrice'))
    # Do not reject all six prices if an independently chosen quote differs from the model's basis.
    # Label the model-only reference separately when it differs from the report quote.
    basis=model_spot if model_spot is not None else spot
    if basis is not None:
        out['referencePrice']=basis
        out['referenceSource']='report-quote' if basis==spot else 'claude-estimate'
    tiers=('conservative','balanced','aggressive')
    for side in ('put','call'):
        source=raw.get(side)
        if not isinstance(source,dict):continue
        values={}
        for tier in tiers:
            v=strike_number(source.get(tier))
            if v is not None and (basis is None or (v<basis if side=='put' else v>basis)):
                values[tier]=v
        invalid=set()
        for i,tier in enumerate(tiers):
            for later in tiers[i+1:]:
                if tier in values and later in values and (values[tier]>=values[later] if side=='put' else values[tier]<=values[later]):
                    invalid.update((tier,later))
        out[side]={t:v for t,v in values.items() if t not in invalid}
    # Without a quote, retain independently estimated numbers only if their two sides do not cross.
    if basis is None and out['put'] and out['call'] and max(out['put'].values())>=min(out['call'].values()):
        out['put']={};out['call']={};out['status']='invalid-geometry'
        return out
    count=len(out['put'])+len(out['call'])
    out['status']='available' if count==6 else 'partial' if count else 'unavailable'
    return out

'''
def apply(path):
    p=Path(path);original=p.read_bytes()
    if hashlib.sha256(original).hexdigest()!=BASE_SHA256:
        raise ValueError('Unreviewed serving strike source; stop.')
    source=original.decode()
    start=source.index('STRIKE LEVELS:');end=source.index('OUTPUT: Search first',start)
    source=source[:start]+STRIKE_PROMPT+source[end:]
    start=source.index('strikeLevels (optional ');end=source.index('headline, summary',start)
    source=source[:start]+SCHEMA+source[end:]
    # Put the required small object before potentially lengthy level evidence.
    marker='levels (up to 8'
    source=source.replace(SCHEMA,'',1).replace(marker,SCHEMA+marker,1)
    start=source.index('def finalize_strikes(');end=source.index('def finalize_report(',start)
    source=source[:start]+HELPER+source[end:]
    # A cross-midnight mismatch must remain visible as unavailable, never relabel prices.
    marker="        if selected_expiration!=context.get('targetDate'):report.pop('strikeLevels',None)"
    replacement="""        if selected_expiration!=context.get('targetDate'):
            report.pop('strikeLevels',None)
            if dte and iso_day(selected_expiration):
                report['strikeLevels']={'version':2,'expiration':selected_expiration,'dte':dte,'status':'horizon-mismatch','put':{},'call':{}}"""
    if source.count(marker)!=1:raise ValueError('Horizon anchor mismatch.')
    source=source.replace(marker,replacement,1)
    compile(source,str(p),'exec');p.write_text(source,encoding='utf-8')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('research_py',type=Path);apply(parser.parse_args().research_py)
    print('Claude strike response fix applied; no deployment performed.')
