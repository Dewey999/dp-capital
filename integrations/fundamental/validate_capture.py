"""Offline replay of owner-collected public SEC ZIP. No network or credentials.
Usage: python validate_capture.py path.zip [--module-dir ../fund-filing-phase2] [--runs 7]
"""
import argparse, datetime as dt, hashlib, importlib, json, pathlib, statistics, sys, time, zipfile
from urllib.parse import urlsplit
def main():
    p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('--module-dir',default=str(pathlib.Path(__file__).parent));p.add_argument('--runs',type=int,default=7);p.add_argument('--output');a=p.parse_args()
    sys.path.insert(0,str(pathlib.Path(a.module_dir).resolve()))
    adapter=importlib.import_module('sec_filing_details')
    with zipfile.ZipFile(a.archive) as z:
        manifest=json.loads(z.read('manifest.json')); verified={}
        for request in manifest['requests']:
            raw=z.read(request['file'])
            assert request['status']=='ok' and len(raw)==request['bytes'] and hashlib.sha256(raw).hexdigest()==request['sha256'],request['file']
            verified[request['file']]=raw
        output={'verified_files':len(verified),'capture_as_of':manifest['asOf'],'symbols':{}}
        effective=dt.date.fromisoformat(manifest['asOf'][:10])
        for sym,cik in manifest['symbols'].items():
            rs=[r for r in manifest['requests'] if r['symbol']==sym]
            bypath={urlsplit(r['url']).path:r for r in rs}
            sub=json.loads(verified[sym+'/submissions.json'])
            facts=json.loads(verified[sym+'/companyfacts.json'])
            assert str(sub['cik']).lstrip('0')==str(cik)==str(facts['cik']).lstrip('0')
            samples=[]; calls=[]; result=None
            def fetch(path):
                calls.append(path)
                if path not in bypath: raise RuntimeError('not captured')
                return verified[bypath[path]['file']]
            for n in range(a.runs):
                calls.clear(); start=time.perf_counter()
                res=adapter.extract_details(sub,sym,cik,fetch,asof=effective)
                samples.append(1000*(time.perf_counter()-start))
                if result is None: result=res
                else: assert result==res,'Non-deterministic filing outputs'
            output['symbols'][sym]={'issuer_cik':cik,'segments':result['segments'],'segmentReconciliation':result.get('segmentReconciliation'),
               'segmentPeriod':result['segmentPeriod'],'insider_count':len(result['insiders']),
               'insiders':result['insiders'],'beneficialHolders':result['ownership'].get('beneficialHolders',[]),
               'earningsEvents':result['earningsEvents'],'partial':result['partial'],'limitations':result['limitations'],
               'request_count':len(calls),'request_bytes':sum(bypath[c]['bytes'] for c in calls if c in bypath),
               'owner_capture_ms_sum':round(sum(bypath[c]['elapsed_ms'] for c in calls if c in bypath),2),
               'replay_ms_median':round(statistics.median(samples),2),'replay_ms_max':round(max(samples),2)}
    out=json.dumps(output,indent=2,ensure_ascii=False)
    if a.output:pathlib.Path(a.output).write_text(out+'\n')
    else:print(out)
if __name__=='__main__':main()
