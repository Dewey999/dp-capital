"""Offline industry replay; failed manifest requests stay missing. Optional supplemental ZIPs
are merged by exact SEC URL only after independent integrity checks. No network."""
import argparse,datetime as dt,hashlib,importlib,json,pathlib,statistics,sys,time,zipfile
from urllib.parse import urlsplit

def main():
    p=argparse.ArgumentParser();p.add_argument('archives',nargs='+');p.add_argument('--module-dir',default=str(pathlib.Path(__file__).parent));p.add_argument('--runs',type=int,default=3);p.add_argument('--output');a=p.parse_args()
    sys.path.insert(0,str(pathlib.Path(a.module_dir).resolve()));adapter=importlib.import_module('sec_filing_details')
    bypath={};failures={};snapshots={};verified_count=0;failed_count=0;capture_asof=None
    for arc in a.archives:
        with zipfile.ZipFile(arc) as z:
            m=json.loads(z.read('manifest.json'));capture_asof=m['asOf']
            for r in m['requests']:
                path=urlsplit(r['url']).path
                if r['status']!='ok':
                    failures[path]=r;failed_count+=1;continue
                d=z.read(r['file']);assert len(d)==r['bytes'] and hashlib.sha256(d).hexdigest()==r['sha256'],r['file']
                bypath[path]=(r,d);verified_count+=1
            for symbol,cik in m.get('symbols',{}).items():
                if f'{symbol}/submissions.json' not in z.namelist():continue
                sub=json.loads(z.read(f'{symbol}/submissions.json'));facts=json.loads(z.read(f'{symbol}/companyfacts.json'))
                assert int(sub['cik'])==int(cik)==int(facts['cik'])
                # preserve predecessor sample separately, never combine CIK.
                snapshots[(symbol,int(cik))]=sub
    output={'verified_files':verified_count,'failed_files':failed_count,'capture_as_of':capture_asof,'symbols':{}}
    for (sym,cik),sub in snapshots.items():
        calls=[];samples=[];result=None
        def fetch(path):
            calls.append(path)
            if path in bypath:return bypath[path][1]
            if failures.get(path,{}).get('http_status')==404:raise RuntimeError('SEC HTTP 404.')
            raise RuntimeError('SEC response unavailable')
        for _ in range(a.runs):
            calls.clear();t=time.perf_counter();res=adapter.extract_details(sub,sym,cik,fetch,asof=dt.date.fromisoformat(capture_asof[:10]));samples.append(1000*(time.perf_counter()-t))
            if result is None:result=res
            else:assert res==result
        key=sym if sum(s==sym for s,c in snapshots)==1 else f'{sym}:{cik}'
        output['symbols'][key]={'issuer_cik':cik,'ticker':sym,'segments':result['segments'],'segmentReconciliation':result.get('segmentReconciliation'),
            'segmentPeriod':result['segmentPeriod'],'segmentStructure':result.get('segmentStructure'),'financialHealthEvidence':result.get('financialHealthEvidence'),
            'insider_count':len(result['insiders']),'insiders':result['insiders'],'beneficialHolders':result['ownership'].get('beneficialHolders',[]),
            'earningsEvents':result['earningsEvents'],'partial':result['partial'],'limitations':result['limitations'],
            'request_count':len(calls),'request_bytes':sum(bypath[c][0]['bytes'] for c in calls if c in bypath),
            'owner_capture_ms_sum':round(sum(bypath[c][0]['elapsed_ms'] if c in bypath else failures.get(c,{}).get('elapsed_ms',0) for c in calls),2),
            'replay_ms_median':round(statistics.median(samples),2),'replay_ms_max':round(max(samples),2)}
    out=json.dumps(output,indent=2,ensure_ascii=False)
    if a.output:pathlib.Path(a.output).write_text(out+'\n')
    else:print(out)
if __name__=='__main__':main()
