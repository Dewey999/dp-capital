"""Read only the specifically named runtime files and published Phase 4 evidence.
Usage: python audit-frozen-provider-evidence.py MAIN P4 RESEARCH_BRANCH_WORKTREE
No provider calls/auth/data/holdout access. Does not rerun already completed experiments.
"""
from pathlib import Path
import sys,hashlib,json,subprocess,re
main,p4,docs=[Path(x).resolve() for x in sys.argv[1:4]]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
head=lambda p:subprocess.check_output(['git','-C',str(p),'rev-parse','HEAD'],text=True).strip()
assert head(main)=='cfd94a894113f879f390e5ab47fd94e3e2fc0492'
assert head(p4)=='41f810a92c0994fb820035e1497206e066b90542'
paths=['index.html','assets/js/journal.js','assets/js/market-intelligence.js','assets/js/price-chart.js','assets/js/software-update.js','client-services.js','release.json']
hashes={name:{f:sha(root/f) for f in paths} for name,root in [('main',main),('p4',p4)]}
checks=['const dpProductionApi=','const dpVaultApi=','const dpVaultRelay=','const dpVaultPreview=','function dpVaultEligible()','function dpVaultUsing(provider)','function dpVaultProvider(path)','function dpCredentials()',"if(location.origin!=="]
def line(root,key):
 rows=[l.strip() for l in (root/'assets/js/journal.js').read_text().splitlines() if l.strip().startswith(key)]
 assert len(rows)==1,(root,key)
 return rows[0]
same={key:line(main,key)==line(p4,key) for key in checks}
assert all(same.values())
assert all("const allowed=location.origin==='https://dewey999.github.io'" in (r/'index.html').read_text() for r in [main,p4])
assert hashes['main']['assets/js/software-update.js']==hashes['p4']['assets/js/software-update.js']
assert hashes['main']['client-services.js']==hashes['p4']['client-services.js']
base=docs/'docs/performance-review/phase4'
readfiles={}
def read(f):
 p=base/f;readfiles[f]=sha(p)
 return p.read_text()
def jsonl(f):return [json.loads(l) for l in read(f).splitlines() if l.strip()]
history=jsonl('results/final2-safety/history-scope-browser.json')
assert len(history)==8 and all(x['pass'] and not x['errors'] and x['providerReads']==x['expected'] for x in history)
portfolio=jsonl('provider-scope/history-account-cause-corrected.jsonl')
extras=jsonl('provider-scope/history-account-extra-corrected.jsonl')
for x in portfolio+extras:
 for k in ['assets/js/journal.js','assets/js/market-intelligence.js','assets/js/price-chart.js','client-services.js']:
  assert x['assetSHA256'][k]==hashes['p4'][k], k
assert len(portfolio)==3 and all(x['result']['firstPass'] and x['result']['recovery'] and len(x['result']['calls'])==2 and not x['result']['errors'] for x in portfolio)
assert len(extras)==4 and all(x['result']['pass'] and not x['result']['errors'] and not x['result']['staleAfter'] for x in extras)
baseline=jsonl('results/final-safety/history-account-repeat.jsonl')
assert len(baseline)==6
provider0=json.loads(read('provider-scope/provider-browser-p3.json'))
provider1=json.loads(read('provider-scope/provider-browser-p4-local.json'))
assert provider0['transportTargets']==['OLDTEST','NEWTEST'] and provider1['transportTargets']==['NEWTEST'] and provider1['rateSteps']==[1,1,1,2] and provider1['pass']
assert provider1['assetSHA256']['client-services.js']==hashes['p4']['client-services.js']
# These browser results are earlier integrated P4 journal and market JS, not final exact lock.
assert provider1['assetSHA256']['assets/js/journal.js']!=hashes['p4']['assets/js/journal.js']
rates=jsonl('provider-scope/alpaca-backoff-full-with-integrated.jsonl')
rate_summary={}
for x in rates:
 rate_summary[x['root']]=[[c[k]['requests'] for k in ['first','foreground','listChange','reopen','recovery']] for c in x['cases']]
assert rate_summary['terminal-phase4-root']==[[1,1,1,1,2]]*2 and rate_summary['terminal-phase4-fi-main']==[[1,2,3,4,5]]*2
soak=jsonl('provider-scope/provider-reconnect-soak.jsonl')
assert len(soak)==5 and all(x['simulatedReconnectCycles']==100 and x['simulatedOwnerRotations']==10 and all(x['soak'][k]==v for k,v in {'maxSockets':1,'sockets':111,'received':100,'active':0,'locksHeld':0,'timers':0}.items()) for x in soak)
unit=read('engine/final2-qualification/unit.tap')
assert '# tests 207' in unit and '# pass 207' in unit and '# fail 0' in unit
focused=read('provider-scope/scope-v3-full.log')
assert 'tests 51' in focused and 'pass 51' in focused
selected=json.loads(read('results/final2-safety/selected-quote-dom.json'))
assert selected['pass'] and selected['data']['selectedPrice'] is None and selected['data']['canonicalPrice'] is None
out={'candidate':head(p4),'productionAtPublishedBaseline':head(main),'documentationCommit':head(docs),'runtimeSHA256':hashes,
'unchangedRouteAndOriginPolicy':same,'identicalBootstrapOriginGuard':True,'softwareUpdateBytesIdentical':True,'clientServicesBytesIdentical':True,
'archivedFinalUnitTests':'207/207 pass','archivedFocusedProviderTests':'51/51 pass','archivedFinalHistoryScope':len(history),'archivedPortfolioForcedInterleavings':len(portfolio),'archivedAdditionalPortfolioControls':len(extras),'archivedSelectedQuoteWrongSymbolRejected':True,
'originalPortfolioFailureBaseline':{arm:{'pass':sum(y['arm']==arm and y['result']['pass'] for y in baseline),'total':sum(y['arm']==arm for y in baseline)} for arm in ['p3','p4']},
'earlierIntegratedProviderBrowser':{'p3':{'targets':provider0['transportTargets'],'rateSteps':provider0['rateSteps']},'p4':{'targets':provider1['transportTargets'],'rateSteps':provider1['rateSteps']},'exactFinalJournalBytes':False},
'archivedExplicit429MockAttempts':rate_summary,'archivedReconnectVM':{'builds':len(soak),'cyclesPerBuild':100,'rotationsPerBuild':10,'maxSocket':1,'endingSocketsLocksTimers':0},
'evidenceSHA256':readfiles,'scope':'offline archived evidence recount and exact source comparison; not fresh live/native qualification, not a repeated experiment'}
print(json.dumps(out,indent=2))
