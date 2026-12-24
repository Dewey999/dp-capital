"""Reported-share EPS reconciliation for native IFRS annual review only.
No parent-attribution or ADR inference; explicit note and independent
statement tags must agree before admission. No network/generic calculations.
"""
import re
from decimal import Decimal,InvalidOperation,ROUND_HALF_UP
from native_quarter_table import NativeTables
from q4_exhibit_validation import expand
LABELS={
 'profit':r'net profit',
 'basic':r'average number of shares outstanding',
 'dilution':r'average dilutive effect of [a-z][a-z -]{1,100}',
 'diluted':r'average number of shares outstanding, including dilutive effect',
 'eps':r'diluted earnings per share',
}
def _decimal(v):
    if not re.fullmatch(r'-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,6})?',v):return None
    try:return Decimal(v.replace(',',''))
    except InvalidOperation:return None

def reported_share_notes(root,contexts,uri,end,currency):
    if not re.fullmatch(r'[A-Z]{3}',currency):return {}
    notes=[n for n in root if n.tag=='{'+uri+'}EarningsPerShareExplanatory' and n.get('contextRef') in contexts and contexts[n.get('contextRef')][0] and contexts[n.get('contextRef')][1]==end and 350<=(end-contexts[n.get('contextRef')][0]).days+1<=380 and n.text]
    if len(notes)!=1 or len(notes[0].text)>250_000:return {}
    note=notes[0];ctx=note.get('contextRef')
    if not re.fullmatch(r'[A-Za-z0-9_.:-]{1,100}',ctx):return {}
    p=NativeTables()
    try:p.feed(note.text);p.close()
    except (ValueError,TypeError,AttributeError):return {}
    if p.hidden or p.skip:return {}
    valid=[]
    for i,table in enumerate(p.tables):
        if i in p.bad or p.blankTrailing.get(i):continue
        grid=[expand(r) for r in table]
        headers=[]
        for j,row in enumerate(grid[:6]):
            ys=[(x,int(v)) for x,v in enumerate(row) if re.fullmatch(r'20\d\d',v)]
            if not 2<=len(ys)<=5 or any(v and not re.fullmatch(r'20\d\d',v) for v in row):continue
            years=[y for _,y in ys]
            if years!=list(range(end.year,end.year-len(years),-1)):continue
            if any(s!=1 for _,s in table[j]):continue
            headers.append((j,ys))
        if len(headers)!=1:continue
        j,ys=headers[0];width=len(grid[j]);fields={}
        for k,rx in LABELS.items():
            rows=[(r,v) for r,v in enumerate(grid[j+1:],j+1) if v and re.fullmatch(rx,re.sub(r'(?<=[A-Za-z])\d{1,2}$','',v[0]),re.I)]
            if len(rows)!=1:break
            row,v=rows[0]
            if len(v)!=width or any(s!=1 for _,s in table[row]) or len(v)<2:break
            wanted=currency+' million' if k=='profit' else currency if k=='eps' else 'in million shares'
            if v[1]!=wanted:break
            raw=[v[x] for x,_ in ys];amounts=[_decimal(x) for x in raw]
            if any(x is None for x in amounts):break
            fields[k]=(v[0],raw,amounts)
        if set(fields)!=set(LABELS):continue
        result={}
        for x,(_,year) in enumerate(ys):
            vals={k:v[2][x] for k,v in fields.items()}
            raw={k:v[1][x] for k,v in fields.items()}
            count={k:vals[k]*1_000_000 for k in ('profit','basic','dilution','diluted')}
            if any(v!=v.to_integral_value() or abs(v)>=10**16 for v in count.values()):continue
            if count['basic']<=0 or count['dilution']<0 or count['diluted']!=count['basic']+count['dilution']:continue
            dp=len(raw['eps'].partition('.')[2])
            if not 2<=dp<=6 or abs(vals['eps'])>=1e6:continue
            if (vals['profit']/vals['diluted']).quantize(Decimal(10)**(-dp),rounding=ROUND_HALF_UP)!=vals['eps']:continue
            result[year]={'scope':'issuer reported consolidated IFRS profit and diluted EPS per reported share; no parent or ADR inference',
                          'noteConcept':'EarningsPerShareExplanatory','noteContext':ctx,'year':year,'currency':currency,
                          'netProfit':int(count['profit']),'basicShares':int(count['basic']),'dilutiveShares':int(count['dilution']),'dilutedShares':int(count['diluted']),
                          'reportedDilutedEps':float(vals['eps']),'decimalPlaces':dp,'labels':{k:v[0] for k,v in fields.items()},'raw':raw}
        if result:valid.append(result)
    return valid[0] if len(valid)==1 else {}
