"""Read-only public static release capture; never uses account/provider endpoints."""
import hashlib,json,re,sys,urllib.request,urllib.parse,mimetypes,datetime,subprocess
from pathlib import Path
R,D=map(lambda x:Path(x).resolve(),sys.argv[1:3]); expected=sys.argv[3]
assert subprocess.check_output(['git','-C',str(R),'rev-parse','HEAD'],text=True).strip()==expected
assert not subprocess.check_output(['git','-C',str(R),'status','--porcelain','--untracked-files=no'])
BASE='https://dewey999.github.io/dp-capital/'
manifest=json.loads((R/'release.json').read_bytes())
paths=['index.html','client-services.js','analysis-worker-refactor.js','v9-engine-refactor.js',*sorted(str(x.relative_to(R)) for d in ['assets/css','assets/js'] for x in (R/d).iterdir() if re.fullmatch(r'.+\.(?:css|m?js)',x.name))]
paths=sorted(paths);fingerprint=hashlib.sha256()
for p in paths:fingerprint.update(p.encode()+b'\0'+(R/p).read_bytes()+b'\0')
assert fingerprint.hexdigest()==manifest['fingerprint']
corpus='\n'.join((R/p).read_text() for p in paths if p.endswith(('.js','.mjs','.html')))
D.mkdir(mode=0o700); records=[]
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*a,**kw):return None
opener=urllib.request.build_opener(NoRedirect())
def fetch(path,url_path):
    assert path in paths+['release.json','assets/dp-login-logo.webp','assets/dp-favicon.svg']
    assert not url_path.startswith('/') and not '..' in url_path and urllib.parse.urlsplit(BASE+url_path).netloc=='dewey999.github.io'
    url=BASE+url_path
    req=urllib.request.Request(url,method='GET',headers={'Accept-Encoding':'identity','Cache-Control':'no-cache','User-Agent':'DP-Capital-Release-Static-Verification'})
    with opener.open(req,timeout=25) as resp:
        assert resp.status==200 and resp.geturl()==url
        body=resp.read(5_000_001)
    assert len(body)<=5_000_000 and body==(R/path).read_bytes(), f'Serving bytes differ: {path}'
    dest=D/path;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(body)
    records.append({'path':path,'url':url,'bytes':len(body),'sha256':hashlib.sha256(body).hexdigest()});print('VERIFIED',path,flush=True)
# Also verify the directory entry point, not only the index.html alias.
fetch('index.html','')
for p in ['release.json',*paths,'assets/dp-login-logo.webp','assets/dp-favicon.svg']:
    full=re.findall(re.escape(p)+r'\?v=[A-Za-z0-9._-]+',corpus)
    if p=='assets/js/market-calendar.mjs':full.extend('assets/js/'+v[2:] for v in re.findall(r'\./market-calendar\.mjs\?v=[A-Za-z0-9._-]+',corpus))
    variants=sorted(set(full)) or [p]
    for v in variants:fetch(p,v)
(D/'static-receipt.json').write_text(json.dumps({'source':'PUBLIC_PAGES_GET','utc':datetime.datetime.now(datetime.UTC).isoformat(),'expectedCommit':expected,'version':manifest['version'],'fingerprint':manifest['fingerprint'],'records':records},indent=2)+'\n')
print('Public static snapshot verified:',manifest['version'],len(records),'GETs')
