"""Test real research button and themed in-app dialog without external API traffic."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
MOCK="""
const user={uid:'mock',email:'example@example.test'};
const authMock={currentUser:user,onAuthStateChanged(fn){setTimeout(()=>fn(user),40)}};
const data={accounts:{Main:{trades:[],openJournal:[]}}};
const ref={on(k,fn){setTimeout(()=>fn({val:()=>structuredClone(data)}),20)},off(){},child(){return this},set(){return Promise.resolve()}};
window.firebase={initializeApp(){},auth:()=>authMock,database:()=>({ref:()=>ref,goOffline(){},goOnline(){}})};
"""
def route(r):
    u=urlsplit(r.request.url)
    if (u.hostname=='www.gstatic.com' and 'firebase' in u.path) or (u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/assets/vendor/firebase/')):
        r.fulfill(content_type='text/javascript',body=MOCK if 'firebase-app-' in u.path else '')
    elif u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/'):
        p=(ROOT/(u.path[len('/dp-capital/'):] or 'index.html')).resolve()
        if ROOT in p.parents and p.is_file():r.fulfill(path=p)
        else:r.abort()
    else:r.abort()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    count=0
    for width,height in [(1440,900),(390,844)]:
        for mode in ('light','dark','system'):
            page=browser.new_page(viewport={'width':width,'height':height},color_scheme='dark' if mode=='system' else mode)
            page.set_default_timeout(5000)
            page.route('**/*',route)
            errors=[];native=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('dialog',lambda d:(native.append(d.message),d.dismiss()))
            page.goto('https://dewey999.github.io/dp-capital/')
            page.locator('body.dashboard-ready').wait_for()
            page.evaluate("""mode=>{
              applyMode(mode);
              window.mockResearchRequests=[];
              dpApi=async(path,options,admit)=>{
                if(path!=='grok-research')throw Error('Offline test');
                if(admit&&!admit())throw Error('Stale test request');
                const body=JSON.parse(options.body);
                mockResearchRequests.push(body);
                return {ok:false,status:503}; // Stop after the non-billable capability check.
              };
              document.getElementById('paTarget').value='TEST';
              document.getElementById('grokKey').value='xai-synthetic-test-key';
            }""",mode)
            page.locator('#v122ArTab').click()
            page.locator('#arProvider').select_option('grok')
            run=page.locator('#grokRun');modal=page.locator('#grokConfirmDialog')
            assert run.locator('svg path').get_attribute('d')==page.locator('#arRun svg path').get_attribute('d')
            assert run.locator('#grokRunLabel').inner_text()=='Research TEST'

            selected=page.locator('#grokModel')
            for model in ('grok-4.3','grok-4.7'):
                selected.select_option(model)
                run.click()
                modal.wait_for(state='visible')
                assert modal.evaluate("e=>e.matches(':modal')")
                assert modal.locator('#grokConfirmTitle').inner_text()=='Research TEST'
                assert model.replace('grok-','Grok ') in modal.locator('#grokConfirmTiming').inner_text()
                assert 'Grok API key' in modal.locator('#grokConfirmMessage').inner_text()
                assert modal.locator('#grokConfirmSkip').is_visible() and not modal.locator('#grokConfirmSkip').is_checked()
                assert modal.locator('#grokConfirmCost').inner_text()=='Actual costs depend on your selected model, token usage and search activity.'
                assert modal.locator('#grokConfirmTiming').inner_text() in ('Grok 4.3 · Economy.','Grok 4.7 · Standard.')
                assert modal.evaluate("""e=>{let r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&getComputedStyle(e).backgroundColor===getComputedStyle(document.querySelector('#arConfirmDialog')).backgroundColor}""")
                assert page.evaluate("mockResearchRequests.length")==0
                # Initial focus is the non-billable action. Enter cancels; Escape and X also cancel.
                assert page.locator('button:focus').get_attribute('value')=='cancel'
                page.keyboard.press('Enter');modal.wait_for(state='hidden')
                run.click();modal.wait_for(state='visible')
                page.keyboard.press('Escape');modal.wait_for(state='hidden')
                run.click();modal.wait_for(state='visible')
                modal.locator('#grokConfirmClose').click();modal.wait_for(state='hidden')
                assert page.evaluate("mockResearchRequests.length")==0
                run.click();modal.wait_for(state='visible')
                modal.locator('button[value=confirm]').click();modal.wait_for(state='hidden')
                page.wait_for_function("mockResearchRequests.length===1 && !document.getElementById('grokRun').disabled")
                requests=page.evaluate("mockResearchRequests.splice(0)")
                assert requests[0]=={'checkOnly':True},requests
                assert len(requests)==1,requests
                assert run.locator('svg').is_visible() and run.locator('#grokRunLabel').inner_text()=='Research TEST'
                count+=1
            # A checked opt-out is stored only after Start Research, never after cancel.
            run.click();modal.wait_for(state='visible')
            modal.locator('#grokConfirmSkip').check()
            modal.locator('button[value=cancel]').last.click();modal.wait_for(state='hidden')
            assert page.evaluate("localStorage.getItem('dp-grok-warning-off:mock:grok-4.7')")!='1'
            run.click();modal.wait_for(state='visible')
            modal.locator('#grokConfirmSkip').check()
            modal.locator('button[value=confirm]').click();modal.wait_for(state='hidden')
            page.wait_for_function("mockResearchRequests.length===1 && !document.getElementById('grokRun').disabled")
            assert page.evaluate("localStorage.getItem('dp-grok-warning-off:mock:grok-4.7')")=='1'
            page.evaluate("mockResearchRequests.length=0")
            run.click()
            page.wait_for_function("mockResearchRequests.length===1 && !document.getElementById('grokRun').disabled")
            assert not modal.is_visible()
            page.evaluate("mockResearchRequests.length=0; localStorage.removeItem('dp-grok-warning-off:mock:grok-4.7')")
            run.click();modal.wait_for(state='visible')
            if width==1440 and mode=='dark':
                modal.screenshot(path='/tmp/dp-grok-matched-dialog.png')
            page.evaluate("document.getElementById('paTarget').value='OTHER';document.getElementById('paTarget').dispatchEvent(new Event('input',{bubbles:true}))")
            modal.wait_for(state='hidden')
            assert page.evaluate("mockResearchRequests.length")==0
            assert not native,native
            assert not errors,errors
            page.close()
    browser.close()
    print(f'PASS {count} real-button mock research confirmation flows across desktop/mobile and all appearance modes.')
