#!/usr/bin/env python3
"""Credential-free, allowlisted GET-only public Pages release verification."""
from pathlib import Path
import argparse,base64,concurrent.futures,hashlib,json,re,sys,time,urllib.parse,urllib.request
B='https://dewey999.github.io/dp-capital/'
p=argparse.ArgumentParser();p.add_argument('checkout',type=Path);a=p.parse_args();R=a.checkout.resolve()
sha=lambda b:hashlib.sha256(b).hexdigest()
version=json.loads((R/'release.json').read_text()); html=(R/'index.html').read_text(); market=(R/'assets/js/market-intelligence.js').read_text();worker=(R/'analysis-worker-refactor.js').read_text();source=html+'\n'+market+'\n'+worker
assert f'<meta name="dp-build" content="{version["version"]}">' in html
paths=sorted(['index.html','client-services.js','analysis-worker-refactor.js','v9-engine-refactor.js']+[str(f.relative_to(R)) for d in ('assets/js','assets/css') for f in (R/d).iterdir() if f.is_file() and f.suffix in ('.js','.mjs','.css')]); assert len(paths)==20
h=hashlib.sha256()
for f in paths:h.update(f.encode()+b'\0'+(R/f).read_bytes()+b'\0')
assert h.hexdigest()==version['fingerprint']
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
jobs=[]
for f in paths:
 keys=set(re.findall(re.escape(f)+r'\?v=([A-Za-z0-9._-]+)',source));assert len(keys)<=1,(f,keys)
 jobs.append((f,f+('?v='+next(iter(keys)) if keys else ''),'fingerprint_asset'))
nonce=str(int(time.time()*1000));jobs += [('index.html','', 'public_root'),('release.json','release.json','release_manifest'),('release.json','release.json?_dp_check='+nonce,'software_update_fresh_manifest'),('index.html','index.html?_dp_check='+nonce,'software_update_fresh_html')]
rootpins=json.loads(re.search(r'const fiHistoryPins=(\{[^;]+\});',market).group(1));assert len(rootpins)==26
pins={}
for letter,digest in sorted(rootpins.items()):
 f='assets/sec/pins/'+letter+'.json';b=(R/f).read_bytes();assert digest=='sha256-'+base64.b64encode(hashlib.sha256(b).digest()).decode();part=json.loads(b);assert not (set(part)&set(pins)),letter;pins.update(part);jobs.append((f,f+'?v='+urllib.parse.quote(digest[7:23],safe=''),'SRI_index'))
assert len(pins)==4377
for t in ['NVDA','HOOD','SPCX','TSLA','GOOGL','SOFI']:
 f='assets/sec/history/'+t+'.json';b=(R/f).read_bytes();d=pins[t];assert d=='sha256-'+base64.b64encode(hashlib.sha256(b).digest()).decode();jobs.append((f,f+'?v='+urllib.parse.quote(d[7:23],safe=''),'SRI_report_sample'))
def get(job):
 f,path,category=job;u=B+path;expected=(R/f).read_bytes();res={'path':f,'requestPath':path,'category':category,'expectedSHA256':sha(expected)}
 try:
  req=urllib.request.Request(u,headers={'Accept-Encoding':'identity','User-Agent':'DP-Capital-Public-Release-Verification'},method='GET');opener=urllib.request.build_opener(NoRedirect())
  with opener.open(req,timeout=30) as r:
   payload=r.read(len(expected)+1);res.update(status=r.status,bytes=len(payload),actualSHA256=sha(payload),match=r.status==200 and r.geturl()==u and payload==expected)
 except Exception as e:res.update(match=False,error=type(e).__name__)
 return res
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as e:results=list(e.map(get,jobs))
receipt={'version':version,'checks':len(results),'passed':sum(x['match'] for x in results),'allPassed':all(x['match'] for x in results),'pinCount':len(pins),'results':results,'scope':'Public static GET only. No Firebase, authentication, provider data or private session.'}
print(json.dumps(receipt,indent=2));sys.exit(0 if receipt['allPassed'] else 1)
