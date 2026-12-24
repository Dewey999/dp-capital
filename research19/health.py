"""Replay the optional matched balance-sheet overlay separately."""
import json,subprocess
from pathlib import Path
from exhibits import load
from financial_health_evidence import extract_financial_health_evidence
results={}
for s,item in json.loads(Path('receipts.json').read_text()).items():
    core=item['core']
    h=core['health']
    if not h:continue
    r=json.loads(Path(s+'submissions.json').read_text())
    cik=int(r['cik'])
    rec=r['filings']['recent']
    i=next(i for i,f in enumerate(rec['form']) if f in ('10-Q','10-K'))
    acc=rec['accessionNumber'][i]
    stem=rec['primaryDocument'][i][:-4]
    prefix=f"/Archives/edgar/data/{cik}/{acc.replace('-','')}/{stem}"
    x,y=prefix+'_htm.xml',prefix+'_lab.xml'
    result={'coreDebt':h.get('debt'),'end':h['end'],'accession':acc}
    results[s]=result
    try:
        proof=extract_financial_health_evidence(load(x),load(y),cik=cik,end=rec['reportDate'][i],accession=acc,
            filed=rec['filingDate'][i],instance_url='https://www.sec.gov'+x,labels_url='https://www.sec.gov'+y)
        raw=subprocess.check_output(['node',str(Path(__file__).with_name('health.js'))],input=json.dumps([h,proof]).encode())
        result.update(evidence=proof,overlayDebt=json.loads(raw).get('debt'))
    except (RuntimeError,ValueError) as exc:result['error']=str(exc)
    print(s,result.get('overlayDebt'),result.get('error',''),flush=True)
Path('health.json').write_text(json.dumps(results,indent=2))
