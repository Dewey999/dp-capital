"""Review-only extraction on two independently inspected, digest-pinned 424B4s."""
from exhibits import load
from lxml import html
from pathlib import Path
import csv,hashlib,json,re
pins={'ANT':'9c4fec539a729619109857e22d0e8fab66ffa10a47b5b34a4b324d9322e84ca6',
      'SPCX':'6c1513e1d9e435ee0e554c4f8322e19ed45793a1b219f6d8e33db55095fd1b10'}
output=[]
def values(rows,prefix,n):
    matches=[x[len(prefix):] for x in rows if x.startswith(prefix)]
    assert len(matches)==1
    fields=matches[0].replace('$','').replace(',','').replace('(','-').replace(')','').split()
    assert len(fields)==n
    return [float(x) for x in fields]
def emit(period,ends,revenue,income,eps):
    for i,end in enumerate(ends):
        output.append(dict(symbol=s,period=period,end=end,revenue=int(revenue[i]*1e6),
            netIncome=int(income[i]*1e6),dilutedEps=eps[i] if eps else None,
            source='https://www.sec.gov'+path,sha256=pins[s]))
for s in pins:
    b=json.loads(Path(s+'submissions.json').read_bytes())
    rec=b['filings']['recent']
    idx=rec['form'].index('424B4')
    acc=rec['accessionNumber'][idx].replace('-','')
    path=f"/Archives/edgar/data/{int(b['cik'])}/{acc}/{rec['primaryDocument'][idx]}"
    raw=load(path)
    if hashlib.sha256(raw).hexdigest()!=pins[s]:raise ValueError('Re-review prospectus')
    for t in html.fromstring(raw).xpath('//table'):
        rows=[re.sub(r'\.{3,}', '', ' '.join(' '.join(x.itertext()).split())) for x in t.xpath('.//tr')]
        if not any(x.startswith('Revenue ') for x in rows):continue
        if s=='ANT' and '(in millions) March 31, 2025' in str(rows[:4]):
            ends=['2025-03-31','2025-06-30','2025-09-30','2025-12-31','2026-03-31','2026-06-30','2026-09-30']
            emit('quarterly',ends,values(rows,'Revenue ',7),values(rows,'Net loss ',7),None)
        if s=='ANT' and 'Year Ended December 31, Nine Months Ended' in str(rows[:4]) and any(x.startswith('Net loss (2) $') for x in rows) and any(x.startswith('Net loss per share') for x in rows):
            emit('annual',['2023-12-31','2024-12-31','2025-12-31'],values(rows,'Revenue ',5),
                 values(rows,'Net loss (2) ',5),values(rows,'Net loss per share attributable to common stockholders, basic and diluted ',5))
        if s=='SPCX' and 'Three Months Ended March 31, Year Ended December 31,' in rows:
            rev=values(rows,'Revenue ',5)
            net=values(rows,'Net income (loss)  ',5)
            eps=values([r for r in rows if '$' in r],'Diluted ',5)
            emit('quarterly',['2026-03-31','2025-03-31'],rev,net,eps)
            emit('annual',['2025-12-31','2024-12-31','2023-12-31'],rev[2:],net[2:],eps[2:])
assert len(output)==15
for k in ('revenue','netIncome'):
    annual=next(r[k] for r in output if r['symbol']=='ANT' and r['period']=='annual' and r['end']=='2025-12-31')
    assert sum(r[k] for r in output if r['symbol']=='ANT' and r['period']=='quarterly' and r['end'].startswith('2025'))==annual
with open('prospectus.csv','w') as f:
    w=csv.DictWriter(f,fieldnames=output[0])
    w.writeheader()
    w.writerows(output)
