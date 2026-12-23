import json,zipfile,sys,os,glob,hashlib
from filing_extract import parse_xbrl
from period_debt_evidence import extract_period_debt_evidence
from datetime import date
def load():
 captures=[os.environ[k] for k in ('DP_OWNER_SEC_ARCHIVE','DP_OWNER_INDUSTRY_ARCHIVE','DP_OWNER_XOM_ARCHIVE','DP_OWNER_EXPANDED_ARCHIVE')]
 for filename in captures:
  with zipfile.ZipFile(filename) as z:
   mf={r['file']:r for r in json.loads(z.read('manifest.json'))['requests']}
   for n in z.namelist():
    if not n.endswith('_htm.xml'):continue
    t=n.split('/')[0];raw=z.read(n);s=json.loads(z.read(t+'/submissions.json'));r=s['filings']['recent'];acc=n.split('/')[2]
    if acc not in r['accessionNumber']:continue
    assert hashlib.sha256(raw).hexdigest()==mf[n]['sha256']
    if not s.get('tickers'):continue
    idx=r['accessionNumber'].index(acc)
    latest=dict(accession=acc,reportDate=r['reportDate'][idx],date=r['filingDate'][idx],form=r['form'][idx],doc=r['primaryDocument'][idx]);root,ns=parse_xbrl(raw)
    yield t,raw,root,ns,dict(submissions=s,ticker=t,cik=int(s['cik']),latest=latest,source_url=mf[n]['url'],asof=date(2026,12,23))
