import csv,statistics,hashlib
from pathlib import Path
def read(name):
    return list(csv.DictReader(Path(name+'.csv').read_text().splitlines()))
data=read('cells')
common=['revenue','netIncome','dilutedEps']
flows=[r for r in data if r['period'] in ('quarterly','annual')]
panel=[r for r in flows if r['metric'] in common]
models=['baseline','phase20','targeted','targetWithExhibit','edgar','openbb','candidate','hybrid']
def count(rows,k):
    return sum(r[k]!='' for r in rows)
def group(rows,column):
    return [(v,[r for r in rows if r[column]==v]) for v in dict.fromkeys(r[column] for r in rows)]
with open('summary.csv','w') as f:
    w=csv.writer(f)
    w.writerow(['panel','group','value','slots',*models])
    for label,rows in [('common',panel),('statements',flows),('all_SEC',data)]:
        for col in ['total','period','symbol','metric']:
            for val,subset in ([('all',rows)] if col=='total' else group(rows,col)):
                w.writerow([label,col,val,len(subset),*[count(subset,m) if label=='common' or m not in ('edgar','openbb') else '' for m in models]])
with open('conflicts.csv','w') as f:
    w=csv.writer(f)
    w.writerow(['symbol','period','end','metric','method','adapter','value','filing_reference','accession'])
    for m in models:
        checked=diff=0
        for r in panel:
            if not r[m] or not r['original']:continue
            checked+=1
            if float(r[m])!=float(r['original']):
                diff+=1
                w.writerow([r[k] for k in ('symbol','period','end','metric','method')]+[m,r[m],r['original'],r['accession']])
        print(m,count(panel,m),checked,diff)
for model,rows in group(read('performance'),'model'):
    print(model,*[statistics.median(float(r[k]) for r in rows) for k in ['cold_ms','cached_ms']])
Path('manifest.txt').write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in sorted(Path('.').iterdir()) if p.suffix in ('.htm','.exhibit') or p.name.endswith(('companyfacts.json','submissions.json','tickers.json','older.json','funds.json'))))
