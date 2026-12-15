"""Mocked browser account-vault smoke. No cloud or provider writes."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlsplit
import json, os, re

ROOT=Path(__file__).resolve().parents[1]
mock="""
const testUser={uid:'mock',email:'demo@example.test',getIdToken:async()=> 'mock-id-token'};
const testAuth={currentUser:testUser,onAuthStateChanged(fn){setTimeout(()=>fn(testUser),80)}};
const testRef={on(k,fn){setTimeout(()=>fn({val:()=>null}),20)},child(){return this},off(){},set(){return Promise.resolve()}};
window.firebase={initializeApp(){},auth:()=>testAuth,database:()=>({ref(){return testRef},goOffline(){},goOnline(){}})};
"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    page=browser.new_page()
    errors=[]; requests=[]; sockets=[]
    state={'finnhub':{'saved':True},'alpaca':{'saved':True,'feed':'iex','environment':'paper'},'claude':{'saved':True}}
    page.on('pageerror',lambda err:errors.append(str(err)))
    def route(r):
        url=urlsplit(r.request.url)
        if url.hostname=='www.gstatic.com' and 'firebase' in url.path:
            r.fulfill(content_type='text/javascript',body=mock if 'firebase-app-' in url.path else '')
        elif url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/'):
            f=(ROOT/(url.path[len('/dp-capital/'):] or 'index.html')).resolve()
            if ROOT in f.parents and f.is_file():r.fulfill(path=f)
            else:r.abort()
        elif url.hostname=='dpcapitalvaultpilot-yb2ljno5wq-uc.a.run.app' or url.hostname=='us-central1-tracker-807d7.cloudfunctions.net':
            if r.request.method=='OPTIONS':
                r.fulfill(status=204,headers={'Access-Control-Allow-Origin':'https://dewey999.github.io','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'})
                return
            name=url.path.rsplit('/',1)[-1]
            body=r.request.post_data_json or {}
            requests.append((name,body))
            if name=='vault-status': data={'providers':state}
            elif name=='vault-forget':
                state[body['provider']]={'saved':False};data={'saved':False}
            elif name=='vault-save':
                state[body['provider']]={'saved':True};data={'saved':True}
            elif name=='finn-quotes':
                data={'quotes':{s:{'price':100,'previousClose':99,'source':'Finnhub stock quote','asOf':'2026-12-14T15:00:00Z'} for s in body.get('symbols',[])}}
            elif name=='market':data={'bars':[{'date':'2026-12-11','close':100}],'ticker':'SPY'}
            elif name=='claude-connect':data={'connected':True,'model':body.get('model')}
            elif name=='finn-crypto':data={'symbol':'COINBASE:BTC-USD' if body.get('pair')=='BTC/USD' else 'COINBASE:ETH-USD'}
            else:data={}
            r.fulfill(content_type='application/json',body=json.dumps(data),headers={'Access-Control-Allow-Origin':'https://dewey999.github.io'})
        else:r.abort()
    def socket(ws):
        def receive(message):
            obj=json.loads(message);sockets.append(obj)
            if obj.get('type')=='auth':ws.send(json.dumps({'type':'ready'}))
        ws.on_message(receive)
    page.route('**/*',route)
    page.route_web_socket(re.compile(r'wss://.*'),socket)
    page.add_init_script('Date.now=()=>Date.parse("2026-12-14T15:00Z")')
    page.goto('https://dewey999.github.io/dp-capital/')
    page.wait_for_function("typeof dpVaultUsing==='function' && ['finnhub','alpaca','claude'].every(dpVaultUsing)",timeout=10000)
    page.wait_for_function("dpHasFinn() && dpHasKeys() && document.getElementById('dpClaudeTop').dataset.state==='on'",timeout=10000)
    assert not errors,errors
    for id in ('paFinnKey','paAlpacaKey','paAlpacaSecret','paClaudeKey'):
        assert page.locator('#'+id).input_value()==''
        assert page.locator('#'+id).get_attribute('placeholder')=='Saved on server'
    assert all('finnhubKey' not in b and 'alpacaKey' not in b and 'alpacaSecret' not in b and 'claudeKey' not in b for n,b in requests)
    assert any(n=='finn-quotes' and b.get('useSavedCredentials') is True for n,b in requests)
    page.wait_for_function("typeof finnRelayReady!=='undefined' && finnRelayReady",timeout=10000)
    assert any(x.get('type')=='auth' for x in sockets)
    page.evaluate("document.getElementById('dpSettings').showModal()")
    page.locator('#v105FinnDisconnect').click()
    assert not page.evaluate("dpVaultUsing('finnhub')")
    assert state['finnhub']['saved'] and not any(n=='vault-forget' for n,b in requests)
    page.locator('#v105RememberFinn').check()
    page.wait_for_function("dpHasFinn() && dpVaultUsing('finnhub')",timeout=10000)
    page.locator('#v105ForgetFinn').click()
    page.locator('#dpDialogOK').click()
    page.wait_for_function("!dpVaultUsing('finnhub') && document.getElementById('v105ForgetFinn').disabled",timeout=10000)
    assert not state['finnhub']['saved']
    page.locator('#paFinnKey').fill('mock-finn-key-12345')
    page.locator('#v105RememberFinn').check()
    page.locator('#dpFinnTest').click()
    page.wait_for_function("dpVaultUsing('finnhub') && !document.getElementById('paFinnKey').value",timeout=10000)
    assert state['finnhub']['saved']
    assert not errors,errors
    print('Managed vault default restoration, keyless provider routing, relay, disconnect, forget and save passed (mock only)')
    browser.close()
