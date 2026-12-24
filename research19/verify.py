"""Independent, deliberately narrow inline-XBRL reader for public filings."""
from decimal import Decimal, InvalidOperation
from pathlib import Path
from functools import lru_cache
from lxml import etree
import hashlib,json
from fetch import symbols

@lru_cache(maxsize=20)
def index(acc):
    p=Path(acc+'.ix')
    return json.loads(p.read_text()) if p.exists() else {}

def read(path,cik):
    root=etree.parse(str(path),etree.XMLParser(no_network=True,resolve_entities=False))
    contexts={}
    for c in root.iterfind('.//{*}context'):
        if c.find('.//{*}segment') is not None or c.find('.//{*}scenario') is not None:continue
        if c.findtext('.//{*}identifier','').lstrip('0')!=str(cik):continue
        contexts[c.get('id')]=(c.findtext('.//{*}startDate',''),c.findtext('.//{*}endDate') or c.findtext('.//{*}instant',''))
    units={u.get('id'):[m.text.split(':')[-1] for m in u.iterfind('.//{*}measure')] for u in root.iterfind('.//{*}unit')}
    out={}
    for x in root.iterfind('.//{*}nonFraction'):
        name=x.get('name','')
        if not name.startswith('us-gaap:') or x.get('contextRef') not in contexts:continue
        tag=name.split(':')[1]
        if units.get(x.get('unitRef')) != (['USD','shares'] if tag=='EarningsPerShareDiluted' else ['USD']):continue
        txt=''.join(x.itertext()).strip().replace(',','')
        try:
            v=Decimal(txt)*10**int(x.get('scale','0'))*(-1 if x.get('sign')=='-' else 1)
        except (InvalidOperation,TypeError):continue
        key='|'.join((tag,*contexts[x.get('contextRef')]))
        out.setdefault(key,set()).add(float(v))
    return {k:sorted(v) for k,v in out.items()}

def proof(p):
    method=p.get('method')
    if method=='operating_cash_flow_minus_capex':
        x=[proof(p['components'][k]) for k in ('ocf','capex')]
    elif method in ('reported','reported_diluted_eps_exact_period','original_fiscal_year_minus_original_nine_month_revenue','cumulative_difference'):
        x=[]
        for f in p['facts']:
            key='|'.join((f['tag'],f.get('start') or '',f['end']))
            vals=index(f['accession']).get(key,[])
            if len(vals)!=1:return None
            x.append(vals[0])
    else:return None
    if None in x or not x:return None
    return x[0] if len(x)==1 else x[0]-x[1]

if __name__=='__main__':
    for s in symbols:
        p=Path(s+'submissions.json')
        if not p.exists():continue
        sub=json.loads(p.read_bytes())
        accs=sub['filings']['recent']['accessionNumber']
        if Path(s+'older.json').exists():
            accs.extend(json.loads(Path(s+'older.json').read_bytes())['accessionNumber'])
        for acc in accs:
            path=Path(acc+'.htm')
            dest=Path(acc+'.ix')
            if path.exists() and not dest.exists():
                try:dest.write_text(json.dumps(read(path,int(sub['cik']))))
                except etree.XMLSyntaxError as e:print(s,acc,str(e)[:100])
