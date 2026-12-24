"""Offline adapters. Preserve provider labels for independent alignment checks."""
import json, math, time
from pathlib import Path
from edgar.entity.parser import EntityFactsParser
from openbb_sec.utils.company_facts import resolve_company_facts
from fetch import symbols

def edgar(data):
    entity=EntityFactsParser.parse_company_facts(data)
    out=[]
    for annual,n in [(False,8),(True,5)]:
        df=entity.income_statement(periods=n,annual=annual,as_dataframe=True)
        if df is None: continue
        for label in df.columns:
            if not label.startswith(('FY ','Q1 ','Q2 ','Q3 ','Q4 ')):continue
            for key,tags in [('revenue',['Revenues','SalesRevenueNet','RevenueFromContractWithCustomerExcludingAssessedTax']),
                             ('netIncome',['NetIncomeLoss']),('dilutedEps',['EarningsPerShareDiluted']),
                             ('grossProfit',['GrossProfit']),('operatingIncome',['OperatingIncomeLoss'])]:
                for tag in tags:
                    if tag in df.index:
                        v=df.loc[tag,label]
                        if isinstance(v,(float,int)) and math.isfinite(v):
                            out.append([label,key,v,tag])
                            break
    return out

def openbb(data):
    result=resolve_company_facts(data,period='both')
    tags=dict(total_revenue='revenue',net_income='netIncome',diluted_eps='dilutedEps',
              gross_profit='grossProfit',operating_income='operatingIncome')
    return [[r['frequency']+r['period_ending'],tags[r['tag']],r['value'],r.get('source')]
            for r in result.income_statement if r['tag'] in tags and r['value'] is not None]

for s in symbols:
    p=Path(s+'companyfacts.json')
    if not p.exists():continue
    for fn in (edgar,openbb):
        data=json.loads(p.read_bytes())
        start=time.perf_counter()
        try: obj={'values':fn(data)}
        except Exception as exc:obj={'error':str(exc)[:200]}
        obj['ms']=round(1000*(time.perf_counter()-start),2)
        Path(s+fn.__name__+'.json').write_text(json.dumps(obj,default=str))
        print(s,fn.__name__,len(obj.get('values',[])),obj.get('error',''),flush=True)
