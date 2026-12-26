"""Compare baseline and candidate with isolated synthetic journal data, no live provider traffic."""
import argparse
import json
import os
from pathlib import Path
from statistics import median
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
ORIGIN='https://dewey999.github.io'
URL=ORIGIN+'/dp-capital/'
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('baseline',type=Path)
parser.add_argument('--runs',type=int,default=3)
parser.add_argument('--trades',type=int,default=2000)
args=parser.parse_args()
assert 1<=args.runs<=10 and 1<=args.trades<=10000

MOCK="""
const testUser={uid:'benchmark-mock',email:'benchmark@example.test',getIdToken:async()=> 'mock-id-token'};
const testAuth={currentUser:testUser,onAuthStateChanged(fn){setTimeout(()=>{window.dpBench.authAt??=performance.now();fn(testUser)},80)}};
const year=new Date().getFullYear();
const trades=Array.from({length:TRADE_COUNT},(_,i)=>({id:'synthetic-'+i,date:year+'-01-'+String(i%28+1).padStart(2,'0'),ticker:'TEST',type:'Stock',stockPnL:1}));
const data={accounts:{Main:{trades}},preferences:{pnlOpen:false},watchlist:[]};
const testRef={on(k,fn){setTimeout(()=>fn({val:()=>data}),20)},child(){return this},off(){},set(){return Promise.resolve()}};
window.firebase={initializeApp(){},auth:()=>testAuth,database:()=>({ref(){return testRef},goOffline(){},goOnline(){}})};
""".replace('TRADE_COUNT',str(args.trades))
INSTRUMENT="""
;(()=>{const original=render;
render=function(...a){const t=performance.now();try{return original.apply(this,a)}finally{window.dpBench.renderMs.push(performance.now()-t);}};
const api=dpApi;
dpApi=function(path,...a){if(path==='vault-status')window.dpBench.vaultAt??=performance.now();return api.call(this,path,...a);};
})();
"""

def run(browser,root):
    root=root.resolve()
    page=browser.new_page()
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    def route(r):
        u=urlsplit(r.request.url)
        if (u.hostname=='www.gstatic.com' and 'firebase' in u.path) or (u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/assets/vendor/firebase/')):
            r.fulfill(content_type='text/javascript',body=MOCK if 'firebase-app-' in u.path else '')
        elif u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/'):
            f=(root/(u.path[len('/dp-capital/'):] or 'index.html')).resolve()
            if root not in f.parents or not f.is_file(): r.abort()
            elif f.name=='journal.js':
                r.fulfill(content_type='text/javascript',body=f.read_text()+INSTRUMENT)
            else: r.fulfill(path=f)
        elif u.path.endswith('/vault-status') and u.hostname=='dpcapitalvaultpilot-yb2ljno5wq-uc.a.run.app':
            headers={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'}
            if r.request.method=='OPTIONS':r.fulfill(status=204,headers=headers)
            else:r.fulfill(content_type='application/json',headers=headers,body=json.dumps({'providers':{k:{'saved':False} for k in ('finnhub','alpaca','claude')}}))
        else:r.abort()
    page.route('**/*',route)
    page.add_init_script("""window.dpBench={renderMs:[]};
    new MutationObserver(()=>{if(document.body?.classList.contains('dashboard-ready'))window.dpBench.readyAt??=performance.now()}).observe(document,{subtree:true,attributes:true,attributeFilter:['class'],childList:true});""")
    page.goto(URL)
    page.wait_for_function("window.dpBench.readyAt!=null && window.dpBench.vaultAt!=null",timeout=12000)
    before=page.evaluate("""()=>({startupMs:dpBench.readyAt,authToVaultMs:dpBench.vaultAt-dpBench.authAt,hiddenRenders:dpBench.renderMs.length,hiddenRenderMs:dpBench.renderMs.reduce((a,b)=>a+b,0),validationDialog:!!document.getElementById('dpObservationPanel')})""")
    page.locator('#proNav [data-pro=journal]').click()
    page.wait_for_function("!document.querySelector('.container>.shell').hidden && window.dpBench.renderMs.length>0")
    before['journalHero']=page.locator('#heroValue').text_content()
    before['totalRenderMs']=page.evaluate('dpBench.renderMs.reduce((a,b)=>a+b,0)')
    assert not errors,errors
    page.close()
    return before

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    baseline=[]; candidate=[]
    for i in range(args.runs):
        # Alternate order to limit warmup bias.
        for root,results in ([(args.baseline,baseline),(ROOT,candidate)] if i%2==0 else [(ROOT,candidate),(args.baseline,baseline)]):
            results.append(run(browser,root))
    browser.close()

assert all(x['hiddenRenders']>=0 for x in baseline),baseline
assert all(x['hiddenRenders']==0 and not x['validationDialog'] for x in candidate),candidate
assert len({x['journalHero'] for x in baseline+candidate})==1,'Journal summary changed'
for name,rows in [('baseline',baseline),('candidate',candidate)]:
    print(name,json.dumps({k:round(median(x[k] for x in rows),2) for k in ('startupMs','authToVaultMs','hiddenRenders','hiddenRenderMs','totalRenderMs')}))
print('PASS: no candidate hidden render; journal summary identical; nonowner dialog not created.')
print('Synthetic mock timings only; not live network latency or a production speed claim.')
