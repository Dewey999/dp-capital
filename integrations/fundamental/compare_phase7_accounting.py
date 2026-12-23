"""Matched core normalization comparison on frozen 28 owner public captures."""
import zipfile,json,datetime as dt,importlib.util,hashlib,argparse
from pathlib import Path
from sec_fundamentals import normalize
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--phase6',type=Path,required=True)
parser.add_argument('--captures',type=Path,nargs=4,required=True,metavar=('PRIMARY','INDUSTRY','XOM','EXPANDED'))
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args()
p=args.phase6
spec=importlib.util.spec_from_file_location('frozen_phase6',p);old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
files=args.captures
def slots(x):
 q=x['quarterly'];a=x['annual'];t=x['ttm'];h=x['health']
 return {**{f'{name}.{r["end"]}.{field}':r.get(field) for name,rows in (('quarter',q),('annual',a)) for r in rows for field in ('revenue','netIncome','dilutedEps','fcf')},
     **{'ttm.'+f:t.get(f) for f in ('revenue','netIncome','fcf','grossMargin','operatingMargin','netMargin','fcfMargin')},
     **{'health.'+f:h.get(f) for f in ('cash','debt','netCash','debtEquity','currentRatio','reportedLongTermDebt')},
     'health.reportedBorrowingComponents':(h.get('reportedBorrowingComponents') or {}).get('value')}
report={}
for file in files:
 with zipfile.ZipFile(file) as z:
  manifest=json.loads(z.read('manifest.json'));req={r['file']:r for r in manifest['requests']}
  for n in z.namelist():
   if not n.endswith('/companyfacts.json'):continue
   t=n.split('/')[0];f=json.loads(z.read(n));s=json.loads(z.read(t+'/submissions.json'))
   assert hashlib.sha256(z.read(n)).hexdigest()==req[n]['sha256']
   assert hashlib.sha256(z.read(t+'/submissions.json')).hexdigest()==req[t+'/submissions.json']['sha256']
   kw={'asof':dt.date(2026,12,23)};cik=int(s['cik'])
   a=old.normalize(f,s,t,cik,**kw);b=normalize(f,s,t,cik,**kw)
   if b.get('identityVerified') is False:continue
   x=slots(a);y=slots(b)
   changed={k:[x.get(k),y.get(k)] for k in sorted(x.keys()|y.keys()) if x.get(k)!=y.get(k)}
   report[t]={'changed':changed,'beforeCoverage':sum(v is not None for v in x.values()),'afterCoverage':sum(v is not None for v in y.values()),'latest':b['quarterly'][0].get('end') if b['quarterly'] else None,'reportedBorrowingComponents':b['health'].get('reportedBorrowingComponents'),'ttmConflicts':{k:v for k,v in b['ttm'].get('provenance',{}).items() if isinstance(v,dict) and v.get('method')=='conflicting_ttm_paths'}}
out={'issuers':len(report),'beforeCoverage':sum(v['beforeCoverage'] for v in report.values()),'afterCoverage':sum(v['afterCoverage'] for v in report.values()),'changedIssuers':{k:v['changed'] for k,v in report.items() if v['changed']},'detail':report}
args.output.write_text(json.dumps(out,indent=2,allow_nan=False)+'\n')
print(json.dumps({k:v for k,v in out.items() if k!='detail'},indent=2))
