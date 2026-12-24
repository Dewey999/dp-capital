"""Replay verified public static Pages snapshot, physically disconnected signed-out fixture only."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import hashlib,json,mimetypes,os,re,sys
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1'
assert not any(len(l.split())>1 and l.split()[1]=='00000000' for l in Path('/proc/net/route').read_text().splitlines())
assert not Path('/proc/net/dev_snmp6').is_dir() or set(os.listdir('/proc/net/dev_snmp6'))<={'lo'}
R=Path(sys.argv[1]).resolve();receipt=json.loads((R/'static-receipt.json').read_text()); expected=receipt['version']; files={}
for rec in receipt['records']:
    p=rec['path'];assert (R/p).is_file() and R in (R/p).resolve().parents
    b=(R/p).read_bytes();assert len(b)==rec['bytes'] and hashlib.sha256(b).hexdigest()==rec['sha256'];files[p]=b
# Strictly local signed-out callback. No real Firebase SDK, account, identity token or storage state supplied.
mock="""window.fixtureCalls={init:0,observer:0,offline:0,unexpected:0};
const deny=()=>{fixtureCalls.unexpected++;throw Error('No actual Firebase workflow is permitted');};
const signedOut={currentUser:null,onAuthStateChanged(fn){fixtureCalls.observer++;setTimeout(()=>fn(null),0);},signInWithEmailAndPassword:deny,signInWithPopup:deny,createUserWithEmailAndPassword:deny,sendPasswordResetEmail:deny,setPersistence:deny};
window.firebase={initializeApp(){fixtureCalls.init++;},auth:()=>signedOut,database:()=>({goOffline(){fixtureCalls.offline++;},goOnline:deny,ref:deny})};"""
served=[];blocked=[];errors=[];socket_attempts=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'],args=['--no-sandbox','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND'])
    ctx=browser.new_context(offline=True,service_workers='block',viewport={'width':1440,'height':920})
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
        u=urlsplit(r.request.url);prefix='/dp-capital/'
        if r.request.method!='GET' or u.scheme!='https' or u.hostname!='dewey999.github.io' or not u.path.startswith(prefix):
            blocked.append((r.request.method,u.hostname,u.path));r.abort();return
        key=u.path[len(prefix):] or 'index.html'
        if key.startswith('__offline_sdk__/10.14.1/firebase-') and key.endswith('-compat.js'):
            assert key in ['__offline_sdk__/10.14.1/firebase-'+x+'-compat.js' for x in ['app','auth','database']]
            r.fulfill(content_type='text/javascript',body=mock if 'firebase-app-' in key else '');served.append(key);return
        if key not in files:
            blocked.append((r.request.method,u.hostname,u.path));r.abort();return
        body=files[key]
        if key=='index.html':
            # Preserve production origin guard and signed-out UI. Strip speculative external connection hints and replace SDK URL with local signed-out fixture only.
            body=''.join(l for l in body.decode().splitlines(keepends=True) if 'rel="preconnect"' not in l and 'rel="dns-prefetch"' not in l).replace('https://www.gstatic.com/firebasejs/','/dp-capital/__offline_sdk__/').encode()
        ctype=mimetypes.guess_type(key)[0] or 'application/octet-stream'
        r.fulfill(content_type=ctype,body=body);served.append(key)
    ctx.route('**/*',route)
    def ws(w):socket_attempts.append('blocked');w.close()
    ctx.route_web_socket(re.compile(r'wss?://.*'),ws)
    page.goto('https://dewey999.github.io/dp-capital/',wait_until='load',timeout=15000)
    page.wait_for_function("document.body.classList.contains('auth-resolved')&&!dpStartup.failed",timeout=10000)
    page.wait_for_function("document.querySelector('#dpUpdateMenuStatus')?.textContent==='You’re up to date'",timeout=10000)
    assert page.locator('#authGate').is_visible() and page.locator('#authSubmit').is_enabled() and page.locator('#googleLogin').is_visible() and page.locator('#googleLogin').is_enabled()
    observed=page.evaluate("""()=>({version:document.querySelector('meta[name=dp-build]').content,updateCurrent:document.querySelector('#dpUpdateCurrent').textContent,updateStatus:document.querySelector('#dpUpdateMenuStatus').textContent,authResolved:document.body.classList.contains('auth-resolved'),authenticated:document.body.classList.contains('authenticated'),dashboardReady:document.body.classList.contains('dashboard-ready'),startupFailed:dpStartup.failed,fixtureCalls:window.fixtureCalls})""")
    assert observed['version']==observed['updateCurrent']==expected and observed['updateStatus']=='You’re up to date' and observed['authResolved'] and not observed['authenticated'] and not observed['dashboardReady'] and not observed['startupFailed']
    assert observed['fixtureCalls']['init']==1 and observed['fixtureCalls']['observer']==1 and observed['fixtureCalls']['offline']>=1 and observed['fixtureCalls']['unexpected']==0
    assert not errors and not socket_attempts and not blocked,{'errors':errors,'blocked':blocked,'socketAttempts':socket_attempts}
    assert 'release.json' in served and 'assets/js/software-update.js' in served
    print(json.dumps({'scope':'Physically disconnected signed-out UI using '+receipt['source']+' snapshot; SDK callback stubbed; no live auth/provider/account/storage access or latency assertion','result':'PASS','publicVersion':expected,'staticReceiptRecords':len(receipt['records']),'browser':browser.version,'observed':observed,'fixtureServed':served,'unapprovedAttempts':blocked,'socketAttempts':socket_attempts,'pageErrors':errors},indent=2))
    ctx.close();browser.close()
