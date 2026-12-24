#!/usr/bin/env python3
"""Read-only local Git/runtime verification. No data retrieval, login, holdout, or network."""
import hashlib,gzip,json,os,pathlib,re,subprocess,sys,datetime
root=pathlib.Path(sys.argv[1]).resolve()
out=pathlib.Path(sys.argv[2]).resolve()
env={**os.environ,'GIT_NO_LAZY_FETCH':'1','GIT_CONFIG_COUNT':'1','GIT_CONFIG_KEY_0':'protocol.allow','GIT_CONFIG_VALUE_0':'never','GIT_TERMINAL_PROMPT':'0'}
def git(repo,*a):return subprocess.check_output(['git','-C',str(repo),*a],env=env)
def text(repo,*a):return git(repo,*a).decode().strip()
def sha(b):return hashlib.sha256(b).hexdigest()
refs={'main':'cfd94a894113f879f390e5ab47fd94e3e2fc0492','p1':'ad7d0f20e9dc7f43bd538052fecde1b544ebfb7e','p2':'98d73c400ac5da4ca5106488bef8cc2ece130dfa','p3':'9e1e30430e9832a326c74c6ed5cbf5dec9fa9325','p4':'41f810a92c0994fb820035e1497206e066b90542'}
repos={k:root/('terminal-phase5-'+k) for k in refs}
review=root/'terminal-phase5-root'
results={}
for key,repo in repos.items():
 assert text(repo,'rev-parse','HEAD')==refs[key]
 assert not text(repo,'status','--porcelain')
 files=sorted(['index.html','client-services.js','analysis-worker-refactor.js','v9-engine-refactor.js']+[str(p.relative_to(repo)) for name in ('assets/css','assets/js') for p in (repo/name).iterdir() if p.suffix in ('.css','.js','.mjs')])
 data=[];fingerprint=hashlib.sha256()
 for name in files:
  b=(repo/name).read_bytes();fingerprint.update(name.encode()+b'\0'+b+b'\0')
  data.append({'path':name,'raw':len(b),'gzip6':len(gzip.compress(b,compresslevel=6,mtime=0)),'sha256':sha(b)})
 release=json.loads((repo/'release.json').read_text());assert release['fingerprint']==fingerprint.hexdigest()
 html=(repo/'index.html').read_text()
 assert f'<meta name="dp-build" content="{release["version"]}">' in html
 assert f'id="dpUpdateCurrent">{release["version"]}</strong>' in html
 scripts=re.findall(r'<script\b[^>]*\bsrc="(https?://[^"]+)"',html)
 styles=re.findall(r'<link\b[^>]*\brel="stylesheet"[^>]*\bhref="(https?://[^"]+)"',html)
 pins=[p for p in (repo/'assets/sec/pins').glob('*.json')]
 pin_bytes=[p.read_bytes() for p in pins]
 results[key]={'commit':refs[key],'tree':text(repo,'rev-parse','HEAD^{tree}'),'build':release['version'],'fingerprint':release['fingerprint'],
   'runtime_files':len(data),'runtime_raw_bytes':sum(x['raw'] for x in data),'runtime_gzip6_bytes':sum(x['gzip6'] for x in data),
   'runtime':data,'external_scripts':scripts,'external_styles':styles,
   'pin_index_count':len(pins),'pin_index_raw_bytes':sum(map(len,pin_bytes)),'pin_index_gzip6_bytes':sum(len(gzip.compress(b,compresslevel=6,mtime=0)) for b in pin_bytes)}
 # Actual local tool checks for exact published candidate only.
 if key=='p4':
  for cmd in [['node','engine-src/build.cjs','--check'],['node','scripts/prepare-release.cjs','--check']]:
   run=subprocess.run(cmd,cwd=repo,env=env,capture_output=True,text=True)
   assert run.returncode==0,(cmd,run.returncode,run.stderr)
   results[key].setdefault('independent_readonly_commands',[]).append({'command':' '.join(cmd),'exit_code':run.returncode,'stdout':run.stdout,'stderr':run.stderr})
 # Commit-identical engine source tree across all.
 assert text(repo,'rev-parse','HEAD:engine-src')=='c313087d294b4958d8158d09c394f4b8d29eee23'
 assert sha((repo/'v9-engine-refactor.js').read_bytes())=='bff98ef9daf576271ac1c963aa7242d81022dda69fbd6b9b360db3f401afdb27'
assert results['p4']['tree']=='d860647a484810578775a331517e483fa15da0da'
assert all(results[k]['external_scripts']==results['main']['external_scripts'] and results[k]['external_styles']==results['main']['external_styles'] for k in results)
assert text(review,'rev-parse','HEAD')=='74715b27ea108954bea8e19ca130a6ac6b60bcf9'
assert not text(review,'diff','--name-status',refs['p4'],'HEAD','--','index.html','release.json','client-services.js','analysis-worker-refactor.js','v9-engine-refactor.js','assets','scripts','engine-src','integrations','research19','validation-status')
assert subprocess.run(['git','-C',str(review),'merge-base','--is-ancestor',refs['main'],refs['p4']],env=env).returncode==0
protected={}
for key in ['assets/sec/history','research19','integrations','integrations/fundamental','engine-src','validation-status']:
 a=text(repos['main'],'rev-parse','HEAD:'+key);b=text(repos['p4'],'rev-parse','HEAD:'+key)
 assert a==b,(key,a,b);protected[key]=a
sec_delta=text(review,'diff','--name-status',refs['main'],refs['p4'],'--','assets/sec').splitlines()
assert len(sec_delta)==26 and all(re.match(r'^A\s+assets/sec/pins/[A-Z]\.json$',l) for l in sec_delta),sec_delta
history_files=text(repos['p4'],'ls-tree','-r','--name-only','HEAD','assets/sec/history').splitlines()
assert len(history_files)==4377
pins_count=text(repos['p4'],'ls-tree','-r','--name-only','HEAD','assets/sec/pins').splitlines();assert len(pins_count)==26
# Only a benchmark-specific dev package was introduced after production.
deps={}
for k,repo in repos.items():
 entries=text(repo,'ls-tree','-r','--name-only','HEAD','perf/package.json','perf/package-lock.json','validation-status/package.json').splitlines()
 deps[k]={name:text(repo,'rev-parse','HEAD:'+name) for name in entries}
 assert deps[k]['validation-status/package.json']==deps['main']['validation-status/package.json']
# Verify published Phase4 final2 receipts; they record the independently run local tree.
arc=review/'docs/performance-review/phase4/engine/final2-qualification'
receipt={}
for line in (arc/'SHA256SUMS').read_text().splitlines():
 digest,name=line.split(None,1);name=name.lstrip('*')
 assert '/' not in name and '\\' not in name
 actual=sha((arc/name).read_bytes());assert actual==digest,name
 receipt[name]=actual
unit=(arc/'unit.tap').read_text();assert re.search(r'^# tests 207$',unit,re.M) and re.search(r'^# pass 207$',unit,re.M) and all(re.search(r'^# '+v+r' 0$',unit,re.M) for v in ['fail','cancelled','skipped','todo']) and not re.search(r'^not ok',unit,re.M)
contracts={}
for k in ['p1','p2','p3','p4']:
 obj=json.loads((arc/('engine-contract-'+k+'.json')).read_text());assert obj['counts']['fullParity']==150 and obj['counts']['rejectedProtocol']==5;contracts[k]=obj['counts']
assert '120 exact snapshots' in (arc/'codex-worker.txt').read_text()
assert 'matched windows 20820' in (arc/'calendar-exhaustive.txt').read_text()
cal=json.loads((arc/'calendar-integrated.json').read_text());assert cal['threeWayComparedChecks']==3042 and cal['defensiveCopyChecks']==302
reopen=json.loads((arc/'historical-reopen.json').read_text());assert reopen['exact']==16
bench=json.loads((arc/'benchmark-component-parity.json').read_text())
assert bench['runtime_tree']==results['p4']['tree'];assert bench['runtime_commit']=='c67ec2482f5706aff3fa8b27672b555b71e9fc62'
for label,path in {'worker':'analysis-worker-refactor.js','cal':'assets/js/exchange-calendar.js','engine':'v9-engine-refactor.js'}.items():
 assert bench['final_component_sha256'][label]==sha((repos['p4']/path).read_bytes())
assert ('TREE '+results['p4']['tree']) in (arc/'protected-archives.txt').read_text()
root_data={'scope':'Public repo source and Git tree metadata only; local checks, no account/login/provider/market/2027 holdout. Source bytes are all local executable/style/HTML files covered by existing release fingerprint, not network transfer. Gzip6 is deterministic per-file compression, not measured Pages bandwidth. SEC pin indexes are separately on-demand, not startup.', 'versions':results,'protected_main_p4_tree_sha1':protected,'sec_history_count':len(history_files),'sec_pin_count':len(pins_count),'sec_delta_main_to_p4':sec_delta,'tracked_package_manifest_blob_ids':deps,'phase4_docs_head':text(review,'rev-parse','HEAD'),'phase4_docs_runtime_equal_to_frozen':True,'main_ancestor_of_p4':True,'phase4_final2_receipt_count':len(receipt),'phase4_final2_receipts':receipt,'unit_pass':207,'contracts':contracts,'codex_worker_exact':120,'calendar_exhaustive':20820,'calendar_integrated':cal['threeWayComparedChecks'],'historical_validation_reopen':reopen['exact'],'final_local_receipt_runtime_tree_equal_to_public':True,'analytical_benchmark_components_equal_public':True,'p5_alias_if_unchanged':'Retain P4 measured runtime; only assert exact alias after P5 final runtime diff or tree comparison.'}
out.mkdir(parents=True,exist_ok=True)
(out/'release-protection.json').write_text(json.dumps(root_data,indent=2)+'\n')
print('PASS exact runtime fingerprints 5/5; P4 engine generator and release check; protected archives; Phase4 final2 receipt manifest and tree; 207/207 historical unit test receipt; exact worker replay receipts; every prior runtime file proof.')
for k,v in results.items():
 print(k,v['runtime_files'],v['runtime_raw_bytes'],v['runtime_gzip6_bytes'],v['pin_index_count'],v['pin_index_raw_bytes'])
