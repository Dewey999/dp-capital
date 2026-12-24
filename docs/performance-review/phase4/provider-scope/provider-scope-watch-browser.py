"""Semantic witness using actual dashboard entry and synthetic provider transport.
Run only inside an empty OS network namespace:
DP_DISCONNECTED_FIXTURE=1 CHROMIUM=/path/to/chrome unshare --user --map-root-user --net python provider-scope-watch-browser.py CHECKOUT
No real login, token, provider request, account or external network. Not a timing benchmark.
"""
from pathlib import Path
import sys,os,json,re,hashlib
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1'
assert Path('/proc/net/route').is_file()
assert set(x.split(':')[0].strip() for x in Path('/proc/net/dev').read_text().splitlines()[2:] if ':' in x)<= {'lo'},'Non-loopback interface exists'
assert not any(len(l.split())>1 and l.split()[1]=='00000000' for l in Path('/proc/net/route').read_text().splitlines()),'Default IPv4 route exists'
assert not Path('/proc/net/dev_snmp6').is_dir() or set(os.listdir('/proc/net/dev_snmp6'))<= {'lo'},'Non-loopback IPv6 interface exists'
root=Path(sys.argv[1]).resolve()
assets=['index.html','assets/js/journal.js','assets/js/market-intelligence.js','client-services.js']
def hashes():return {a:hashlib.sha256((root/a).read_bytes()).hexdigest() for a in assets}
locked=hashes()
source=(root/'tests/benchmark_selection.py').read_text()
setup=source[source.index('mock="""'):source.index('    result=page.evaluate')]
def one(old,new):
 global setup
 assert setup.count(old)==1,old
 setup=setup.replace(old,new)
one("if url.hostname=='www.gstatic.com' and 'firebase' in url.path:","if url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/__offline_sdk__/'):")
one('page=browser.new_page()',"page=browser.new_page(viewport={'width':1540,'height':950},service_workers='block')\n    page.context.set_offline(True)")
one("if ROOT in f.parents and f.is_file():r.fulfill(path=f)",'''if ROOT in f.parents and f.name=='index.html' and f.is_file():
                markup=''.join(line for line in f.read_text().splitlines(keepends=True) if 'rel="preconnect"' not in line and 'rel="dns-prefetch"' not in line)
                markup=markup.replace('https://www.gstatic.com/firebasejs/','/dp-capital/__offline_sdk__/')
                assert 'securetoken.googleapis.com' not in markup
                r.fulfill(content_type='text/html',body=markup)
            elif ROOT in f.parents and f.is_file():r.fulfill(path=f)''')
one("            requests.append((name,body))",'''            requests.append((name,body))
            if name=='quotes' and 'RATEA' in body.get('symbols',[]):
                if rate_mode['blocked']:
                    r.fulfill(status=429,content_type='application/json',body=json.dumps({'error':'Synthetic rate limit'}),headers={'Access-Control-Allow-Origin':'https://dewey999.github.io'})
                else:
                    data={'quotes':{'RATEA':{'price':105,'previousClose':100,'source':'Alpaca IEX (single exchange)','asOf':rate_mode['asOf']}}}
                    r.fulfill(content_type='application/json',body=json.dumps(data),headers={'Access-Control-Allow-Origin':'https://dewey999.github.io'})
                return''')
rate_mode={'blocked':True,'asOf':'2026-12-14T15:02:00Z'}
exec(setup+'    return page,errors,requests')
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND'])
 page,errors,requests=measure(browser,root)
 scope_result=page.evaluate("""async()=>{
  if(dpTokenFlight)await dpTokenFlight.promise;
  const user=auth.currentUser,original=user.getIdToken;let release,tokenCalls=0;
  user.getIdToken=()=>{tokenCalls++;return new Promise(r=>release=r)};
  const old=dpMarket('market',{target:'OLDTEST',historyOnly:true}).then(()=>({ok:true}),e=>({ok:false,reason:e.message}));
  await Promise.resolve();if(!release)throw Error('Mock token lookup did not enter');++dpAlpacaGeneration;
  const current=dpMarket('market',{target:'NEWTEST',historyOnly:true}).then(()=>({ok:true}),e=>({ok:false,reason:e.message}));
  release('mock-id-token');const completed=await Promise.all([old,current]);user.getIdToken=original;
  return {completed,tokenCalls};
 }""")
 assert not scope_result['completed'][0]['ok'] and scope_result['completed'][1]['ok'] and scope_result['tokenCalls']==1,scope_result
 transport=[b.get('target') for n,b in requests if n=='market' and b.get('target') in ('OLDTEST','NEWTEST')]
 page.evaluate("""()=>{document.documentElement.dataset.watch='on';watchlist=['RATEA','RATEB'];syncWatchAlpaca();}""")
 page.wait_for_function("watchSession && watchSession.retry>Date.now() && !watchSession.controller",timeout=8000)
 expiry=page.evaluate('watchSession.retry')
 def count():return sum(n=='quotes' and 'RATEA' in b.get('symbols',[]) for n,b in requests)
 steps=[count()]
 page.evaluate("""()=>{stopWatchAlpaca();syncWatchAlpaca()}""")
 page.wait_for_function("watchSession && watchSession.retry>Date.now() && !watchSession.controller",timeout=8000);steps.append(count())
 page.evaluate("""()=>{watchlist=['RATEB','RATEA','RATEC'];syncWatchAlpaca()}""")
 page.wait_for_function("watchSession && watchSession.retry>Date.now() && !watchSession.controller",timeout=8000);steps.append(count())
 rate_mode['blocked']=False
 page.evaluate("""until=>{Date.now=()=>until;syncWatchAlpaca();}""",expiry)
 page.wait_for_function("watchPrice('RATEA')?.price===105 && !watchSession?.controller",timeout=8000);steps.append(count())
 assert not errors,errors
 assert hashes()==locked,'Runtime source changed during witness'
 out={'assetSHA256':locked,'browser':browser.version,'transportTargets':transport,'scopeResult':scope_result,'rateSteps':steps,'pass':transport==['NEWTEST'] and steps==[1,1,1,2],'uncaughtPageErrors':len(errors),'note':'Actual dashboard entry with synthetic credentials/token and intercepted REST/WS in verified empty OS namespace; no latency measurement'}
 print(json.dumps(out));page.close();browser.close()
