#!/usr/bin/env python3
"""Static cache-key/worker consistency diagnostic; no connection to production. Run python3 -B asset_keys.py ROOT REF [REF ...]."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import argparse, collections, hashlib, json, re
from audit_archive import blob

class Links(HTMLParser):
    def __init__(self): super().__init__();self.roles=collections.defaultdict(lambda:collections.defaultdict(set))
    def add(self,role,url):
        u=urlsplit(url)
        if u.scheme or u.netloc or u.path.startswith('/') or '..' in Path(u.path).parts:return
        if u.path.endswith(('.js','.css')):self.roles[u.path][role].add(u.path+('?' + u.query if u.query else ''))
    def handle_starttag(self,t,attrs):
        d=dict(attrs)
        if t=='script' and d.get('src'):self.add('script',d['src'])
        if t=='link' and d.get('href'):
            rel=d.get('rel','').lower().split()
            if 'preload' in rel and d.get('as') in ('style','script'):self.add('preload',d['href'])
            if 'stylesheet' in rel:self.add('style',d['href'])

def graph(get):
    x=Links();x.feed(get("index.html").decode())
    js=get("assets/js/market-intelligence.js").decode()
    wrappers=re.findall(r"new Worker\(\s*['\"]([^'\"]+\.js(?:\?[^'\"]*)?)['\"]\s*\)",js)
    if len(wrappers)!=1:raise ValueError("unsupported worker constructor; review the graph manually")
    x.add('worker',wrappers[0])
    worker=get(urlsplit(wrappers[0]).path).decode()
    im=re.findall(r"\bimportScripts\(([^)]*)\)",worker)
    if len(im)!=1: raise ValueError("unsupported importScripts form")
    args=re.fullmatch(r"""\s*(?:['"][^'"]+['"]\s*,\s*)*['"][^'"]+['"]\s*""",im[0])
    if not args:raise ValueError("unsupported importScripts declaration")
    for url in re.findall(r"""['"]([^'"]+)['"]""",args.group()):x.add('worker-import',url)
    return x.roles
def analyze(old,new):
    a,b=graph(old),graph(new);issues=[]; changed=[]
    fingerprint=lambda s:hashlib.sha256(s).hexdigest()
    for path,roles in sorted(b.items()):
        req=set().union(*(urls for role,urls in roles.items() if role!='preload'))
        pre=roles.get('preload',set())
        if pre and pre!=req:issues.append({'path':path,'reason':'preload and consumer URL(s) differ','preload':sorted(pre),'consumers':sorted(req)})
        if path in a and old(path)!=new(path):
            oldkeys=set().union(*a[path].values());newkeys=set().union(*roles.values());overlap=oldkeys&newkeys
            changed.append({'path':path,'before':fingerprint(old(path)),'after':fingerprint(new(path)),'oldKeys':sorted(oldkeys),'newKeys':sorted(newkeys)})
            if overlap:issues.append({'path':path,'reason':'changed bytes reuse cache URL','URLs':sorted(overlap)})
    return {'scannedCandidateAssets':len(b),'changedReferencedAssets':changed,'issues':issues}
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('checkout',type=Path);p.add_argument('references',nargs='+');args=p.parse_args();repo=args.checkout.resolve()
    result={r:analyze(lambda path:blob(repo,r,path),lambda path:(repo/path).read_bytes()) for r in args.references}
    print(json.dumps(result,indent=2,allow_nan=False))
    raise SystemExit(int(any(row['issues'] for row in result.values())))

