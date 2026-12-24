#!/usr/bin/env python3
"""Read-only P4 retrospective. Usage: python reanalyze_phase4_adverse.py docs/performance-review/phase4
Verifies compressed evidence receipts and complete planned trial ledger; no browser/provider/account.
Paired differences are medians of within-block page summaries. Pooled descriptions are labeled separately.
"""
from pathlib import Path
import collections,gzip,hashlib,json,math,statistics as S,sys
H=lambda b:hashlib.sha256(b).hexdigest()
ARMS=('main','p1','p2','p3','p4','p3copy')

def require(test,message):
 if not test: raise ValueError(message)

def read(path,name):
 manifest=json.loads((path/'compressed-evidence-manifest.json').read_text())[name]
 data=(path/(name+'.gz')).read_bytes();raw=gzip.decompress(data)
 require(len(data)==manifest['gzipBytes'] and H(data)==manifest['gzipSHA256'] and len(raw)==manifest['bytes'] and H(raw)==manifest['sha256'],'Saved compressed evidence checksum mismatch '+name)
 return raw

def nearest(vals,p):
 return sorted(vals)[max(0,math.ceil(len(vals)*p)-1)]

def describe(x):return {'n':len(x),'median':S.median(x),'min':min(x),'max':max(x),'mad':S.median(abs(v-S.median(x)) for v in x),'p95':nearest(x,.95) if len(x)>=20 else None,'p99':nearest(x,.99) if len(x)>=100 else None}

def campaign(path):
 protocol=json.loads((path/'protocol.json').read_text());rows=[json.loads(l) for l in read(path,'trials.jsonl').splitlines()];summary=json.loads(read(path,'summary.json'))
 orders=protocol['orders'];plan=[(i+1,j+1,arm) for i,order in enumerate(orders) for j,arm in enumerate(order)]
 require([(r['block'],r['position'],r['arm']) for r in rows]==plan,'Ledger mismatch')
 attempts=[json.loads(l) for l in (path/'attempts.jsonl').read_text().splitlines()]
 require([(r['block'],r['position'],r['arm']) for r in attempts]==plan,'Attempt ledger mismatch')
 require(protocol['sourceSHA256']['p3']==protocol['sourceSHA256']['p3copy'],'P3 A/A not identical')
 require(protocol['sourceSHA256']['p4']['releaseFingerprint']=='421c91c7a0910d8a9e479fd2b9e401b88c843f46e9782dcad1cc222da9852f21','Wrong frozen P4')
 invalid=[{k:r.get(k) for k in ('block','position','arm','exit','valid')} for r in rows if not r.get('valid')]
 complete=[i+1 for i in range(len(orders)) if all(r['valid'] and r['exit']==0 for r in rows if r['block']==i+1)]
 sets={a:{r['block']:r['page'] for r in rows if r['arm']==a and r['block'] in complete} for a in ARMS}
 require(complete,'No complete blocks')
 def times(p):return p['startup']
 metrics={
  'dashboardReady':lambda p:[times(p)['dashboardReady']], 'alpacaReady':lambda p:[times(p)['alpaca']], 'finnReady':lambda p:[times(p)['finn']],
  'vaultFetchWrapperStart':lambda p:[times(p)['vault-status']], 'marketFetchWrapperStart':lambda p:[times(p)['market']],
  'revealToAlpacaObserverGap':lambda p:[times(p)['alpaca']-times(p)['dashboardReady']],
  'vaultToMarketFetchWrapperGap':lambda p:[times(p)['market']-times(p)['vault-status']],
  'marketFetchWrapperToAlpacaObserverGap':lambda p:[times(p)['alpaca']-times(p)['market']],
  'cold':lambda p:p['cold'], 'zoom':lambda p:p['zoom'], 'zoomDrawElapsed':lambda p:p['chartWork']['zoom']['ms'],
  'zoomDrawCount':lambda p:[len(p['chartWork']['zoom']['ms'])], 'zoomMutationRecords':lambda p:[p['chartWork']['zoom']['changes']],
  'marketCalls':lambda p:[p['marketCalls']], 'quoteCalls':lambda p:[p['quoteCalls']], 'longTaskCount':lambda p:[len(p['tasks'])],
 }
 out={}
 for name,fn in metrics.items():
  per={a:{b:fn(p) for b,p in sets[a].items()} for a in ARMS}
  per_arm={a:describe([v for b in complete for v in per[a][b]]) for a in ARMS}
  contrasts={}
  for ref,cand in [('p3','p4'),('main','p4'),('p3','p3copy')]:
   diffs=[S.median(per[cand][b])-S.median(per[ref][b]) for b in complete]
   contrasts[cand+'Minus'+ref]={'byBlock':diffs,'medianPaired':S.median(diffs),'positiveBlocks':sum(v>0 for v in diffs),'negativeBlocks':sum(v<0 for v in diffs),'pooledMedianDiff':per_arm[cand]['median']-per_arm[ref]['median']}
  if name=='zoom':
   for a in ARMS:
    per_arm[a]['eventsAtLeast50Ms']=sum(v>=50 for xs in per[a].values() for v in xs);per_arm[a]['pagesWithAtLeast50Ms']=sum(any(v>=50 for v in xs) for xs in per[a].values())
  out[name]={'arms':per_arm,'contrasts':contrasts}
 diagnostics={a:[{'block':r['block'],'position':r['position'],'dashboardReady':times(r['page'])['dashboardReady'],'alpacaReady':times(r['page'])['alpaca']} for r in rows if r['arm']==a and r['block'] in complete] for a in ARMS}
 return {'attempted':len(attempts),'valid':len(rows)-len(invalid),'invalid':invalid,'completeBlocks':complete,'mode':protocol['mode'],'DPR':protocol['DPR'],'browser':protocol.get('browser'),'AAIdentical':True,'phase4Fingerprint':protocol['sourceSHA256']['p4']['releaseFingerprint'],'hostCounterAvailable':any(v is not None for r in rows for k in ('hostBefore','hostAfter') for v in r[k].values()),'metrics':out,'startupByOrder':diagnostics,
         'notes':'Retrospective descriptive decomposition, not new prospective tests. startup request-start and mutation-observer state times are harness timestamps, not provider response measurements or pure CPU. All blocks preserved; inferential intervals remain in original P4 summary.'}
if __name__=='__main__':
 root=Path(sys.argv[1]);print(json.dumps({m:campaign(root/'results'/('market-final-'+m)) for m in ('sequential','concurrent')},indent=2,allow_nan=False))
