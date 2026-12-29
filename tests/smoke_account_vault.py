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
    state={'finnhub':{'saved':True},'alpaca':{'saved':True,'feed':'sip','environment':'paper'},'claude':{'saved':True}}
    page.on('pageerror',lambda err:errors.append(str(err)))
    def route(r):
        url=urlsplit(r.request.url)
        if (url.hostname=='www.gstatic.com' and 'firebase' in url.path) or (url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/assets/vendor/firebase/')):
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
            elif name=='quotes' and state['alpaca']['feed']=='iex':
                data={'quotes':{s:{'price':111,'previousClose':101,'source':'Alpaca IEX (single exchange)','asOf':'2026-12-14T15:00:09Z'} for s in body['symbols']}}
            elif name=='quotes':
                data={'quotes':{s:{'price':103,'previousClose':101,'source':'Alpaca SIP','asOf':'2026-12-14T15:00:01Z'} for s in body['symbols']}}
            elif name=='finn-quotes':
                data={'quotes':{s:{'price':100,'previousClose':99,'source':'Finnhub stock quote','asOf':'2026-12-14T15:00:00Z'} for s in body.get('symbols',[])}}
            elif name=='market':data={'bars':[{'date':'2026-12-11','close':100}],'ticker':'SPY'}
            elif name=='claude-connect':data={'connected':True,'model':body.get('model')}
            elif name=='finn-crypto':data={'symbol':'COINBASE:BTC-USD' if body.get('pair')=='BTC/USD' else 'COINBASE:ETH-USD'}
            else:data={}
            r.fulfill(content_type='application/json',body=json.dumps(data),headers={'Access-Control-Allow-Origin':'https://dewey999.github.io'})
        else:r.abort()
    def socket(ws):
        if ws.url=='wss://stream.data.alpaca.markets/v2/sip':
            def alpaca(message):
                msg=json.loads(message)
                if msg['action']=='auth':
                    assert msg['key']=='mock-device' and msg['secret']=='mock-secret'
                    ws.send(json.dumps([{'T':'success','msg':'authenticated'}]))
                elif msg['action']=='subscribe':
                    assert msg['trades']==['QQQ','SPY']
                    ws.send(json.dumps([{'T':'subscription','trades':msg['trades']},
                        {'T':'t','S':'SPY','p':106,'i':42,'c':['@'],'t':'2026-12-14T15:00:03Z'}]))
            ws.on_message(alpaca)
            return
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
    page.evaluate("""()=>{
        Date.now=()=>Date.parse('2026-12-14T15:00:02Z');
        document.documentElement.setAttribute('data-watch','on');
        watchlist=['SPY','QQQ'];
        dpStreamTick();
    }""")
    page.wait_for_function("['SPY','QQQ'].every(s=>watchRows.get(s)?.row.getAttribute('aria-description').includes('Alpaca SIP'))",timeout=5000)
    assert page.evaluate("['SPY','QQQ'].every(s=>!watchRows.get(s).row.hasAttribute('title'))")
    # Displayed prices and symbols must not inherit a native browser tooltip.
    assert page.evaluate("""()=>[...watchRows.values()].every(({row})=>
        [...row.querySelectorAll('.v910-ticker,.q-price,.q-chg,.q-sub')].every(e=>!e.closest('[title]')))""")
    assert any(n=='quotes' and b=={'useSavedCredentials':True,'symbols':['SPY','QQQ']} for n,b in requests)
    assert page.evaluate("watchRows.get('SPY').row.getAttribute('aria-description').includes('trade age at receipt 1.0 s')")
    assert page.evaluate("watchPrice('SPY').change===2 && dpSharedQuote('SPY')?.source!=='Alpaca SIP'")
    page.evaluate("""()=>dpPublishQuotes({SPY:{price:104,previousClose:99,asOf:new Date(Date.now()).toISOString(),source:'Finnhub stock trade'}},true)""")
    page.wait_for_function("watchRows.get('SPY').row.getAttribute('aria-description').includes('Finnhub stock trade') && watchPrice('QQQ').price===103",timeout=3000)
    page.evaluate('dpStreamTick()')
    page.wait_for_function("document.getElementById('dpAlpacaTop').ariaDescription?.includes('1/2 rows on SIP')",timeout=3000)
    def check_header(symbol,source):
        page.wait_for_function("""([s,source])=>{
            const row=watchRows.get(s),card=document.querySelector('#dpOverview [data-symbol="'+s+'"]');
            return row&&card&&card.ariaDescription?.includes(source)&&card.querySelector('strong').textContent===row.price.textContent&&
                card.querySelector('.v902-change').textContent===row.change.textContent+' · Day';
        }""",arg=[symbol,source],timeout=3500)
    check_header('SPY','Finnhub')
    check_header('QQQ','Alpaca SIP')
    state['alpaca']['feed']='iex'
    page.evaluate("""()=>{
        ++dpAlpacaGeneration;
        document.getElementById('dpFeed').value='iex';
        Date.now=()=>Date.parse('2026-12-14T15:00:10Z');
        watchlist=['SPY','SPCX','QQQ'];
        dpPublishQuotes({QQQ:{price:110,previousClose:99,asOf:new Date(Date.now()).toISOString(),source:'Finnhub stock trade'}},true);
        dpStreamTick();
    }""")
    page.wait_for_function("['SPY','SPCX'].every(s=>watchRows.get(s)?.row.getAttribute('aria-description').includes('Alpaca IEX (single exchange)'))",timeout=5000)
    assert any(n=='quotes' and b=={'useSavedCredentials':True,'symbols':['SPY','SPCX']} for n,b in requests)
    check_header('SPY','Alpaca IEX')
    check_header('QQQ','Finnhub')
    page.evaluate("""()=>dpPublishQuotes({SPY:{price:104,previousClose:99,asOf:'2026-12-14T15:00:07Z',source:'Finnhub stock quote'}})""")
    check_header('SPY','Alpaca IEX')
    assert page.evaluate("watchPrice('SPY').change===12 && dpSharedQuote('SPY').price===104 && watchPrice('QQQ').price===110")
    page.evaluate('dpStreamTick()')
    page.wait_for_function("document.getElementById('dpAlpacaTop').ariaDescription?.includes('2/3 rows on IEX')",timeout=3000)
    page.evaluate("""()=>dpPublishQuotes({SPY:{price:112,previousClose:99,asOf:new Date(Date.now()).toISOString(),source:'Finnhub stock trade'}},true)""")
    check_header('SPY','Finnhub')
    page.evaluate('''()=>{
        watchlist=['AMZN','META'];
        dpPublishQuotes(Object.fromEntries(watchlist.map((s,i)=>[s,{price:i?99:103,previousClose:null,
            asOf:new Date(Date.now()).toISOString(),source:'Finnhub stock trade'}])),true);
        dpStreamTick();
    }''')
    page.wait_for_function('''()=>['AMZN','META'].every((s,i)=>{
        const r=watchRows.get(s);
        return r?.delta.textContent===(i?'-2.00':'+2.00') &&
            r.change.textContent===(i?'-1.98%':'+1.98%') && r.row.getAttribute('aria-description').includes('Finnhub stock trade');
    })''',timeout=4000)
    assert page.evaluate("dpSharedQuote('AMZN').previousClose===null && watchPrice('AMZN').price===103")
    # Two consecutive increases must both restart the flash, with no extra tick.
    animations=page.evaluate('''()=>{
        const el=watchRows.get('META').price;
        const run=dir=>{
            dpPriceFlash('META',dir);
            paintWatchlist();
            const style=getComputedStyle(el);
            return [style.animationName,style.animationDuration];
        };
        return [run('up'),run('up'),run('dn')];
    }''')
    assert {a[0] for a in animations[:2]}=={'dpPriceUp','dpPriceUpAlt'},animations
    assert animations[2][0].startswith('dpPriceDown') and all(a[1]=='0.75s' for a in animations)
    page.emulate_media(reduced_motion='reduce')
    assert page.evaluate("getComputedStyle(watchRows.get('META').price).animationName==='none'")
    page.emulate_media(reduced_motion='no-preference')
    state['alpaca']['feed']='sip'
    # Long provider details must stay readable and inside the viewport.
    for width in (1440, 768, 390):
        page.set_viewport_size({'width':width,'height':900})
        page.evaluate("document.getElementById('dpConnectionMenu').open=true")
        page.wait_for_function("document.querySelectorAll('.dp-provider-description').length===4 && [...document.querySelectorAll('.dp-provider-description')].every(e=>e.textContent.length>0)")
        page.wait_for_timeout(100)
        layout=page.locator('.dp-connection-list').evaluate('''el=>{
            const box=el.getBoundingClientRect();
            return {left:box.left,right:box.right,width:innerWidth,details:[...el.querySelectorAll('.dp-provider-description')].map(d=>({w:d.clientWidth,h:d.clientHeight,overflow:d.scrollWidth>d.clientWidth+1}))};
        }''')
        assert layout['left']>=0 and layout['right']<=width+1,layout
        assert all(d['w']>100 and d['h']<100 and not d['overflow'] for d in layout['details']),layout
        page.evaluate("document.getElementById('dpConnectionMenu').open=false")
    page.set_viewport_size({'width':1440,'height':900})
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
    page.evaluate("""()=>{
        dpVaultState.selected.alpaca=false; ++dpAlpacaGeneration;
        document.getElementById('paAlpacaKey').value='mock-device';
        document.getElementById('paAlpacaSecret').value='mock-secret';
        document.getElementById('dpFeed').value='sip';
        v105AlpacaEnabled=true;
        watchlist=['SPY','QQQ']; Date.now=()=>Date.parse('2026-12-14T15:00:04Z');
        dpStreamTick();
    }""")
    page.wait_for_function("watchRows.get('SPY')?.row.getAttribute('aria-description').includes('Alpaca SIP · stream') && watchPrice('SPY').price===106",timeout=5000)
    assert not errors,errors
    print('Managed vault default restoration, keyless provider routing, relay, disconnect, forget and save passed (mock only)')
    page.evaluate("dpStopStreams()")
    page.wait_for_timeout(150)
    browser.close()
