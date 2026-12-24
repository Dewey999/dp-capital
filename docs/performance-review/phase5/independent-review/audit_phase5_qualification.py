#!/usr/bin/env python3
"""Independent lightweight audit on saved evidence, no timing or account/provider access.
Usage: python -B audit_phase5_qualification.py CHECKOUT STARTUP_DIR ZOOM_MATRIX_DIR
CHECKOUT must include completed P4 historical protocol and the frozen public P4 Git object.
STARTUP_DIR includes gzip receipt ledgers; ZOOM_MATRIX_DIR includes trial and attempt JSONL.
"""
from pathlib import Path
from collections import Counter
import base64,gzip,hashlib,json,math,os,re,statistics as S,subprocess,sys
from html.parser import HTMLParser
H=lambda v:hashlib.sha256(v).hexdigest()
P4='41f810a92c0994fb820035e1497206e066b90542'
TREE='d860647a484810578775a331517e483fa15da0da'
PROD='cfd94a894113f879f390e5ab47fd94e3e2fc0492'
P3='9e1e30430e9832a326c74c6ed5cbf5dec9fa9325'
FP='421c91c7a0910d8a9e479fd2b9e401b88c843f46e9782dcad1cc222da9852f21'
VERSION='20261224.143550.415'
def require(x,msg):
 if not x:raise ValueError(msg)
def git(repo,*a):return subprocess.check_output(['git','-C',str(repo),'-c','protocol.allow=never',*a],env={**os.environ,'GIT_NO_LAZY_FETCH':'1','GIT_TERMINAL_PROMPT':'0'})
def oid(repo,ref,p=''):return git(repo,'rev-parse',ref+(':'+p if p else '^{tree}')).decode().strip()
def blob(repo,ref,p):return git(repo,'show',ref+':'+p)
def rows(p):
 if p.suffix=='.gz':raw=gzip.decompress(p.read_bytes())
 else:raw=p.read_bytes()
 return [json.loads(l) for l in raw.splitlines()]
def nearest(x,p):return sorted(x)[math.ceil(len(x)*p)-1]
def pct(x):return {'n':len(x),'median':S.median(x),'p95':nearest(x,.95) if len(x)>=20 else None,'p99':nearest(x,.99) if len(x)>=100 else None}
def paired(table,reference,candidate,fn=S.median):
 a,b=table[reference],table[candidate];d=[fn(b[k])-fn(a[k]) for k in sorted(a)];return {'byBlock':d,'median':S.median(d),'n':len(d)}
def ledger(path,trials,attempts,expected_arms,blocks):
 p=json.loads((path/'protocol.json').read_text());rs=rows(path/trials);att=rows(path/attempts);orders=p['orders'];require(len(orders)==blocks,'Unexpected block count');
 plan=[(i+1,j+1,a) for i,order in enumerate(orders) for j,a in enumerate(order)]
 for r in (rs,att):require([(x['block'],x['position'],x['arm']) for x in r]==plan,'Ledger not exact plan')
 require(all(Counter(order)==Counter(expected_arms) for order in orders),'Each block must contain all arms')
 require(all(Counter(order[pos] for order in orders)=={a:blocks//len(expected_arms) for a in expected_arms} for pos in range(len(expected_arms))),'Unbalanced position')
 require(Counter((a,b) for order in orders for a,b in zip(order,order[1:]))=={(a,b):blocks//len(expected_arms) for a in expected_arms for b in expected_arms if a!=b},'Unbalanced predecessor')
 require(all(r['valid'] and r['exit']==0 for r in rs),'Failed page; disposition required')
 return p,rs,{'attempts':len(att),'validPages':len(rs),'blocks':blocks,'browser':p['browser'],'playwright':p['playwright'], 'browserBinarySHA256':p['browserBinarySHA256'],'trialFileSHA256':H((path/trials).read_bytes()),'attemptFileSHA256':H((path/attempts).read_bytes()),'protocolSHA256':H((path/'protocol.json').read_bytes()),'hostCountersAvailable':any(v is not None for r in rs for k in ('hostBefore','hostAfter') for v in r[k].values())}

def startup(path,reference):
 for line in (path/'SHA256SUMS').read_text().splitlines():
  h,f=line.split();require(H((path/f).read_bytes())==h,'Startup evidence checksum mismatch '+f)
 arms=('main','p3','p4','p4copy');p,rs,out=ledger(path,'trials.jsonl.gz','attempts.jsonl.gz',arms,8)
 require(p['refs']=={'main':PROD,'p3':P3,'p4':P4,'p4copy':P4},'Unexpected startup refs')
 require(all(p['sourceSHA256'][a]==reference['sourceSHA256'][a] for a in ('main','p3','p4')),'Startup measured sources differ from locked P4 historical matrix')
 require(p['sourceSHA256']['p4copy']==p['sourceSHA256']['p4'],'P4 A/A differs')
 require(p['DPR']==reference['DPR']==2 and p['fixtureSHA256']['tests/benchmark_selection.py']==reference['fixtureSHA256']['tests/benchmark_selection.py'],'P4 startup fixture mismatch')
 for r in rs:
  q=r['page'];require(q['devicePixelRatio']==2 and q['visibility']=='visible' and len(q['cold'])==3 and q['streamRecords']==q['streamBatches']==0,'Not exact pretraffic prefix')
  require(q['marketCalls']==q['quoteCalls']==3 and Counter(q['requests'])==Counter({'vault-status':1,'finn-quotes':2,'market':1,'claude-connect':1,'finn-crypto':2}),'Unexpected startup/cold route count')
 metrics={'startup':lambda q:[q['startup']['dashboardReady']],'alpaca':lambda q:[q['startup']['alpaca']],'cold':lambda q:q['cold'],'coldFirst':lambda q:q['cold'][:1],'coldSecond':lambda q:q['cold'][1:2],'coldThird':lambda q:q['cold'][2:]}
 out['metrics']={}
 for m,fn in metrics.items():
  a={arm:{r['block']:fn(r['page']) for r in rs if r['arm']==arm} for arm in arms}
  d={'pooled':{arm:pct([v for x in a[arm].values() for v in x]) for arm in arms},'paired':{f'{b}Minus{c}':paired(a,c,b) for c,b in [('p3','p4'),('main','p4'),('p4','p4copy')]}}
  if m=='cold':d['pageP95Paired']=paired(a,'p3','p4',lambda x:nearest(x,.95)) # page maximum, distinct from the original pooled-resampled p95
  out['metrics'][m]=d
 out['A_A_identical']=True;out['routeCountsIdentical']=True;out['streamRecords']=0;out['pilotPagesNotPooled']=2
 return out

def zoom(path,reference):
 arms=('p3a','p3b','p4');trial='trials.jsonl.gz' if (path/'trials.jsonl.gz').is_file() else 'trials.jsonl';p,rs,out=ledger(path,trial,'attempts.jsonl',arms,6)
 require(p['sourceSHA256']['p3a']==p['sourceSHA256']['p3b']==reference['sourceSHA256']['p3'],'P3 A/A mismatch')
 require(p['sourceSHA256']['p4']==reference['sourceSHA256']['p4'],'P4 runtime mismatch')
 require(p['DPR']==2 and p['fixtureSHA256']['tests/benchmark_selection.py']==reference['fixtureSHA256']['tests/benchmark_selection.py'],'Zoom fixture identity mismatch')
 table={arm:{r['block']:r['page'] for r in rs if r['arm']==arm} for arm in arms}
 semantic=[];calls_exact=[]
 for b in range(1,7):
  sig=[];calls=[]
  for a in arms:
   q=table[a][b];require(not q['errors'] and not q['profiled'],'Invalid timed zoom page')
   require(len(q['init']['admittedBars'])==210 and len(q['groups'])==2 and {g['mode'] for g in q['groups']}=={'quiet','traffic'},'Incorrect fixture')
   groups={}
   for g in q['groups']:
    require(len(g['frames'])==len(g['draws'])==60 and g['mutations']==120 and g['streamsValid'] and len(g['quoteValues'])==25 and g['selected']=='TEST','Zoom/witness mismatch')
    groups[g['mode']]={'views':[d['view'] for d in g['draws']],'reset':[f['resetDisabled'] for f in g['frames']],'quoteValues':g['quoteValues'],'selected':g['selected'],'stamp':g['quoteStamp'],'summary':g['summary'],'periodList':g['periodList']}
   sig.append({'bars':q['init']['admittedBars'],'groups':groups,'key':q['keyboardVisual']})
   calls.append(q['init']['calls'])
  semantic.append(all(s==sig[0] for s in sig))
  calls_exact.append(all(s==calls[0] for s in calls))
 require(all(semantic),'Semantic equality failed')
 out['exactSemanticBlocks']=sum(semantic);out['exactBlocksIncludingSetupCalls']=sum(calls_exact);out['A_A_identical']=True
 out['optionalSPCXCallsPages']={a:sum(['finn-quotes','SPCX'] in q['init']['calls'] for q in table[a].values()) for a in arms}
 out['modes']={}
 for mode in ('quiet','traffic'):
  a={arm:{b:[f['elapsed'] for f in next(g for g in q['groups'] if g['mode']==mode)['frames']] for b,q in table[arm].items()} for arm in arms}
  out['modes'][mode]={'pooled':{arm:pct([v for x in a[arm].values() for v in x]) for arm in arms},'pairedMedian':{f'{b}Minus{c}':paired(a,c,b) for c,b in [('p3a','p4'),('p3b','p4'),('p3a','p3b')]},'pairedPageP95':{f'{b}Minus{c}':paired(a,c,b,lambda x:nearest(x,.95)) for c,b in [('p3a','p4'),('p3b','p4'),('p3a','p3b')]},'atLeast50Ms':{arm:sum(v>=50 for x in a[arm].values() for v in x) for arm in arms}}
 return out

def frozen(repo):
 require(oid(repo,P4)==TREE,'Frozen P4 object not exact')
 head=git(repo,'rev-parse','HEAD').decode().strip();changed=git(repo,'diff','--name-only',P4,head).decode().splitlines()
 require(all(f.startswith(('docs/','perf/','tests/')) for f in changed),'P5 introduced a runtime/nonreview change')
 # Verify actual worktree bytes as well as committed blobs (including every fingerprint asset).
 paths=sorted(['index.html','client-services.js','analysis-worker-refactor.js','v9-engine-refactor.js']+[p.relative_to(repo).as_posix() for d in ('assets/css','assets/js') for p in (repo/d).iterdir() if p.is_file() and p.suffix in ('.js','.mjs','.css')]);h=hashlib.sha256()
 for f in paths:
  orig=blob(repo,P4,f);require(orig==blob(repo,head,f)==(repo/f).read_bytes(),'Runtime asset changed: '+f);h.update(f.encode()+b'\0'+orig+b'\0')
 require(h.hexdigest()==FP,'Fingerprint changed')
 manifest=(repo/'release.json').read_bytes();require(manifest==blob(repo,P4,'release.json')==blob(repo,head,'release.json'),'Release metadata changed')
 r=json.loads(manifest);require(r['version']==VERSION and r['fingerprint']==FP,'Unexpected release metadata')
 protected={}
 for f in ('engine-src','v9-engine-refactor.js','assets/sec/history','assets/js/account-and-watchlist.js','assets/js/software-update.js','assets/css','client-services.js'):
  refs=[oid(repo,k,f) for k in (PROD,P3,P4,head)];require(len(set(refs))==1,'Protected object changed '+f);protected[f]=refs[0]
 for f in ('assets/sec','assets/js/market-intelligence.js','assets/js/journal.js','assets/js/price-chart.js','analysis-worker-refactor.js','assets/js/exchange-calendar.js','integrations'):
  refs=[oid(repo,k,f) for k in (P4,head)];require(len(set(refs))==1,'Frozen Phase 4 source changed '+f);protected[f]=refs[0]
 return {'reviewCommitAtAudit':head,'lockedP4':P4,'lockedTree':TREE,'runtimeExact':True,'version':VERSION,'fingerprint':FP,'manifestAssets':len(paths),'trackedReviewOnlyDeltaPaths':len(changed),'preservedObjects':protected}

def native_component(repo):
    n=repo/'docs/performance-review/phase5/native-review';m=json.loads((n/'DP-Capital-Phase5-Offline-Chart-Review.manifest.json').read_text());b=(n/'DP-Capital-Phase5-Offline-Chart-Review.html').read_bytes()
    require(m['runtimeCommit']==P4 and m['runtimeTree']==TREE and m['noLiveApp'] is True,'Incorrect component provenance')
    require(len(b)==m['bytes'] and H(b)==m['htmlSha256'],'Component HTML hash mismatch')
    for f,v in m['assetSha256'].items():require(H(blob(repo,P4,f))==v,'Native component source mismatch '+f)
    scripts=re.findall(rb'<script(?:\s[^>]*)?>(.*?)</script>',b,re.S|re.I)
    require(len(scripts)==3 and [H(s) for s in scripts]==m['scriptHashes'],'Unexpected component scripts')
    class Page(HTMLParser):
        def __init__(self):super().__init__();self.csp=[];self.refs=[];self.forms=0;self.passwords=0
        def handle_starttag(self,t,attrs):
            a=dict(attrs)
            if t=='meta' and a.get('http-equiv','').lower()=='content-security-policy':self.csp.append(a['content'])
            for k in ('href','src','action','srcset'):
                if k in a:self.refs.append((t,k,a[k]))
            self.forms+=t=='form';self.passwords+=t=='input' and a.get('type','').lower()=='password'
    page=Page();page.feed(b.decode());csp=m['contentSecurityPolicy'];require(page.csp==[csp] and not page.refs and not page.forms and not page.passwords,'Unsafe component markup')
    require(all(x in csp for x in ("default-src 'none'","connect-src 'none'","frame-src 'none'","worker-src 'none'","form-action 'none'")) and all('sha256-'+base64.b64encode(bytes.fromhex(H(s))).decode() in csp for s in scripts),'Component script/CSP mismatch')
    require(not re.search(rb'\b(?:fetch|XMLHttpRequest|WebSocket|indexedDB|localStorage)\b',b),'Unexpected network/storage symbol')
    smoke=json.loads((n/'native-chart-smoke.json').read_text());require(smoke['artifactSha256']==H(b) and len(smoke['steps'])==15 and all(x['pass'] for x in smoke['steps']) and not smoke['errors'] and not smoke['consoleErrors'] and smoke['requests']==[{'scheme':'file'}],'Component smoke receipt mismatch')
    return {'htmlSHA256':H(b),'bytes':len(b),'sourceAssetsMatch':len(m['assetSha256']),'scriptsMatch':len(scripts),'CSPExactAndDenyExternal':True,'noResourceRefsOrForms':True,'savedLinuxSmokePass':len(smoke['steps']),'nativeOrLiveGatePassed':False}
if __name__=='__main__':
 repo=Path(sys.argv[1]).resolve();s=Path(sys.argv[2]).resolve();z=Path(sys.argv[3]).resolve();old=json.loads((repo/'docs/performance-review/phase4/results/market-final-concurrent/protocol.json').read_text());print(json.dumps({'frozenRuntime':frozen(repo),'startup':startup(s,old),'zoom':zoom(z,old),'nativeComponent':native_component(repo),'scope':'Independent read-only ledger, semantic data and Git-object audit. No new benchmark timings; existing intervals retained in specialist reports. No native/live gate inferred.'},indent=2,allow_nan=False))
