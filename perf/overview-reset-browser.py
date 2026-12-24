"""Offline real-DOM witness for startup / credential resets and account switches.
All HTTP and WebSocket traffic intercepted. No real auth, accounts or provider calls.
CHROMIUM=/path/to/chrome python perf/overview-reset-browser.py /path/to/checkout
This is a correctness/DOM-work fixture, not a timing benchmark.
"""
import json, os, re, sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
root=Path(sys.argv[1]).resolve()
template=(root/'tests/benchmark_selection.py').read_text()
setup=template[template.index('mock="""'):template.index('    result=page.evaluate')]
# Preserve the synthetic account flow and network routes; extend only the mock
# with a second synthetic identity and fixed public logo response.
setup=setup.replace("uid:'mock',email:","uid:sessionStorage.getItem('dp-fixture-uid')||'mock',email:")
setup=setup.replace("onAuthStateChanged(fn){setTimeout(()=>fn(testUser),80)}", "onAuthStateChanged(fn){window.fixtureSwitch=uid=>{sessionStorage.setItem('dp-fixture-uid',uid);testAuth.currentUser={...testUser,uid};fn(testAuth.currentUser);};setTimeout(()=>fn(testUser),80)}")
setup=setup.replace("        else:r.abort()\n    def socket", "        elif url.hostname=='logoapi.sh':\n            requests.append(('logo',{'path':url.path}))\n            r.fulfill(content_type='image/svg+xml',body='<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"12\" height=\"12\"><circle cx=\"6\" cy=\"6\" r=\"4\" fill=\"gray\"/></svg>')\n        else:r.abort()\n    def socket")
setup=setup.replace("    page.goto('https://dewey999.github.io/dp-capital/')", "    page.add_init_script(\"\"\"(()=>{window.fixtureAddedCards=0;new MutationObserver(rs=>{for(const r of rs)if(r.target.id==='dpOverview')fixtureAddedCards+=Array.from(r.addedNodes).filter(x=>x.nodeType===1&&x.matches('.v103-card')).length;}).observe(document,{childList:true,subtree:true});})()\"\"\")\n    page.goto('https://dewey999.github.io/dp-capital/')")
# Delay only the synthetic vault response to witness cache-first authorisation.
setup=setup.replace('await new Promise(resolve=>setTimeout(resolve,80));',"await new Promise(resolve=>setTimeout(resolve,name==='vault-status'?600:80));")
CACHE_FIRST="(()=>{const uid=sessionStorage.getItem('dp-fixture-uid')||'mock';const price=uid==='mock'?191:291;localStorage.setItem('dpWatchLast:v2:'+uid,JSON.stringify({SPY:{price,prevClose:price-1,source:'Finnhub stock quote',updatedAt:Date.parse('2026-12-14T14:57Z')}}));window.fixtureReadyCards=null;new MutationObserver(()=>{if(!fixtureReadyCards&&document.body?.classList.contains('dashboard-ready'))fixtureReadyCards=[...document.querySelector('#dpOverview').children].map(c=>({symbol:c.dataset.symbol,price:c.querySelector('strong').textContent,title:c.title,metadata:c.querySelector('.dp-quote-meta').textContent}));}).observe(document,{childList:true,attributes:true,subtree:true});})()"
setup=setup.replace("    page.goto('https://dewey999.github.io/dp-capital/')", f"    page.add_init_script({CACHE_FIRST!r})\n    page.goto('https://dewey999.github.io/dp-capital/')")
assert "fixtureSwitch" in setup and "url.hostname=='logoapi.sh'" in setup and 'fixtureReadyCards' in setup
setup=setup.replace("    page.wait_for_function('times.alpaca && times.finn && times.claude && document.body.classList.contains(\"dashboard-ready\")',timeout=6000)", "    try:\n        page.wait_for_function('times.alpaca && times.finn && times.claude && document.body.classList.contains(\"dashboard-ready\")',timeout=10000)\n    except Exception:\n        print('STARTUP DIAGNOSTIC',errors,page.evaluate(\"()=>({times,body:document.body.className,ready:typeof dpHasKeys==='function'&&dpHasKeys(),finn:typeof dpHasFinn==='function'&&dpHasFinn(),status:document.querySelector('#dpStartupText').textContent,first:window.fixtureReadyCards})\"),[r for r,b in requests],file=sys.stderr);raise")
exec(setup+'    return page,errors,requests')
signedout_setup=setup.replace('currentUser:testUser','currentUser:null').replace('setTimeout(()=>fn(testUser),80)','setTimeout(()=>fn(null),80)').replace('def measure(browser,ROOT):','def measure_signedout(browser,ROOT):').replace('mock="""','mock_signedout="""').replace('body=mock if','body=mock_signedout if')
signedout_setup=signedout_setup[:signedout_setup.index("    try:\n        page.wait_for_function('times.alpaca")]+'    page.wait_for_function(\'document.body.classList.contains("auth-resolved") && !authorized && !document.querySelector("#authSubmit").disabled\',timeout=6000)\n'
exec(signedout_setup+'    return page,errors,requests')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND'])
    def run_case(changed_layout):
        page,errors,requests=measure(browser,root)
        startup=page.evaluate('fixtureAddedCards')
        first=page.evaluate('fixtureReadyCards')
        assert len(first)==4 and first[0]['symbol']=='SPY' and '191' in first[0]['price'] and 'Last reported' in first[0]['metadata'],first
        result=page.evaluate("""changed=>{
          const host=document.querySelector('#dpOverview'), initial=[...host.children];
          const m=new MutationObserver(()=>{});m.observe(host,{childList:true});
          const sample=()=>({latest:document.querySelector('#dpOverviewLatest').textContent,
           latestTitle:document.querySelector('#dpOverviewLatest').title,
           cards:[...host.children].map(c=>{const p=c.querySelector('strong'),ch=c.querySelector('.v902-change'),meta=c.querySelector('.dp-quote-meta'),logo=c.querySelector('.v908-logo');return {symbol:c.dataset.symbol,name:c.querySelector('.v904-market-label>small').textContent,price:p.textContent,priceClass:p.className,change:ch.textContent,changeClass:ch.className,changeHidden:ch.hidden,meta:meta.textContent,metaTitle:meta.title,title:c.title,stale:c.getAttribute('data-stale'),logoAria:logo.getAttribute('aria-hidden'),logoAlt:logo.querySelector('img')?.alt??null};})});
          const dispatch=detail=>document.dispatchEvent(new CustomEvent('dpMarketQuotes',{detail}));
          const stamp=new Date(Date.now()).toISOString();
          const q=(price,previousClose=100,source='Finnhub stock quote',asOf=stamp)=>({price,previousClose,source,asOf});
          // Controlled session cache and canonical quote state, no credentials or network.
          dpWatchCacheUid=activeUid;dpWatchCache=Object.create(null);quotes={};
          ++dpCredentialGeneration;dispatch({SPY:q(777), 'BTC/USD':q(990,null)});
          dispatch({SPY:q(778,100,'Finnhub stock quote',new Date(Date.now()+1).toISOString())});
          const priced=sample();
          if(!priced.cards.some(c=>c.price.includes('778')&&c.priceClass.includes('dp-price-up'))||!priced.cards.some(c=>c.symbol==='BTC/USD'&&c.changeHidden))throw Error('Fixture price/flash did not render');
          ++dpCredentialGeneration;dispatch({});const empty=sample();
          const retained=initial.every((c,i)=>host.children[i]===c),directAdds=m.takeRecords().reduce((n,r)=>n+[...r.addedNodes].filter(x=>x.nodeType===1).length,0);
          dpWatchCache.QQQ={price:321,prevClose:300,source:'Finnhub stock quote',updatedAt:Date.now()-180000};
          ++dpCredentialGeneration;dispatch({});const cached=sample();
          dpWatchCache=Object.create(null);++dpCredentialGeneration;dispatch({});
          if(changed){prefs.marketOverview=JSON.stringify([['QQQ','Updated QQQ description'],['SPY','Updated SPY description'],['BTC/USD','BTC test'],['ETH/USD','ETH test']]);window.dpApplyOverviewPrefs();}
          // Seed canonical accepted quotes through actual publisher (which also updates the UI).
          dpPublishQuotes({SPY:{...q(888),symbol:'SPY'},QQQ:{...q(889),symbol:'QQQ'}});
          dispatch({SPY:q(888),QQQ:q(889)});
          const preSignout=sample();
          if(!preSignout.cards.some(c=>c.price.includes('888')))throw Error('Fixture sign-out has no selected price');
          lockDashboard();const afterSignout=sample();m.disconnect();
          return {priced,empty,retained,directAdds,cached,preSignout,afterSignout,authorized,bodyReady:document.body.classList.contains('dashboard-ready')};
        }""",changed_layout)
        # Actual mock auth account change drives the app's existing reload protection.
        # New document starts with a separate synthetic UID and fresh provider mock values.
        with page.expect_navigation(wait_until='load',timeout=12000):
            page.evaluate("setTimeout(()=>fixtureSwitch('fixture-other-user'),0)")
        page.wait_for_function('authorized && activeUid==="fixture-other-user" && times.alpaca && times.finn && times.claude && document.body.classList.contains("dashboard-ready")',timeout=10000)
        restored=page.evaluate("""()=>({uid:activeUid,authorized,prices:[...document.querySelector('#dpOverview').children].map(c=>c.querySelector('strong').textContent),title:document.querySelector('#dpOverviewLatest').title,firstVisible:fixtureReadyCards})""")
        assert not errors,errors
        assert restored['authorized'] and restored['uid']=='fixture-other-user' and not any('888' in x or '889' in x for x in restored['prices']) and '291' in restored['firstVisible'][0]['price'] and 'Last reported' in restored['firstVisible'][0]['metadata'],restored
        summary={**result,'startupCardsAdded':startup,'firstVisible':first,'newSyntheticAccount':restored,'mockRequestCounts':{r:sum(n==r for n,b in requests) for r,b in requests},'uncaughtPageErrors':len(errors)}
        def blank(row):return row['price']=='—' and not row['priceClass'] and row['change']=='—' and row['changeClass']=='v902-change' and not row['changeHidden'] and not row['meta'] and not row['metaTitle'] and not row['title'] and row['stale'] is None
        summary['pass']=result['retained'] and result['directAdds']==0 and all(blank(c) for c in result['empty']['cards']) and not result['afterSignout']['cards'] and result['afterSignout']['latest']=='Quotes unavailable' and not result['authorized'] and not result['bodyReady']
        matching=[c for c in result['cached']['cards'] if c['symbol']=='QQQ']
        assert len(matching)==1 and '321' in matching[0]['price'] and matching[0]['stale']=='true' and 'Last reported' in matching[0]['meta'],result['cached']
        assert all(c['price']=='—' for c in result['cached']['cards'] if c['symbol']!='QQQ'),result['cached']
        page.close();return summary
    page,errors,requests=measure_signedout(browser,root)
    # Allow dispatched synthetic image requests to settle; no latency inference.
    page.wait_for_timeout(150)
    signedout=page.evaluate("()=>({cards:document.querySelector('#dpOverview').children.length,addedCards:fixtureAddedCards,title:document.querySelector('#dpOverviewLatest').title,authorized,appReady:document.body.classList.contains('dashboard-ready')})")
    signedout['logoRequests']=sum(n=='logo' for n,b in requests);signedout['providerRequests']=sum(n not in ('logo',) for n,b in requests);signedout['pass']=not signedout['cards'] and not signedout['addedCards'] and not signedout['logoRequests'] and not signedout['providerRequests'] and not errors and not signedout['authorized'] and not signedout['appReady']
    assert not errors,errors;page.close()
    data={"signedout":signedout,"chromium":browser.version,"fixture":"intercepted all network; synthetic identity and quotes; actual DOM/auth callback lifecycle","sameLayout":run_case(False),"changedLayout":run_case(True)}
    print(json.dumps(data,indent=2));browser.close()
