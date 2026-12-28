"""Test Claude model picker and confirmation via real controls; all traffic is mocked or blocked."""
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
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto('https://dewey999.github.io/dp-capital/')
            page.locator('body.dashboard-ready').wait_for()
            page.evaluate("""mode=>{
              applyMode(mode);
              window.mockResearchRequests=[];
              dpApi=async(path,options)=>{
                if(path!=='claude-connect')throw Error('Offline test');
                const {model}=JSON.parse(options.body);
                mockResearchRequests.push({path,model});
                return {ok:true,json:async()=>({connected:true,model,referenceQuoteVersion:1})};
              };
              document.getElementById('paTarget').value='TEST';
              document.getElementById('paClaudeKey').value='synthetic-claude-key';
            }""",mode)
            page.locator('#v122ArTab').click()
            selector=page.locator('#claudeModel')
            settings=page.locator('#v122Model')
            assert selector.input_value()==settings.input_value()=='claude-haiku-5-5'
            assert not page.locator('#grokModel').is_visible()
            # Selection before connecting must not send any requests.
            selector.select_option('claude-sonnet-5-6')
            assert settings.input_value()=='claude-sonnet-5-6'
            assert page.evaluate("mockResearchRequests.length")==0
            page.locator('#arMore').click()
            page.locator('#arSettings').click()
            page.locator('#paClaudeKey').fill('synthetic-claude-key')
            page.locator('#dpClaudeConnect').click()
            page.wait_for_function("dpClaudeStatus.textContent.includes('Sonnet 5.6 verified')")
            page.locator('#dpSettingsClose').click()
            for model,label in [('claude-haiku-5-5','Haiku 5.5'),('claude-sonnet-5-6','Sonnet 5.6'),('claude-opus-5-6','Opus 5.6')]:
                selector.select_option(model)
                page.wait_for_function("label=>dpClaudeStatus.textContent.includes(label+' verified')",arg=label)
                assert settings.input_value()==model
                assert page.evaluate("localStorage.getItem('dp-research-model:mock')")==model
                assert page.evaluate("mockResearchRequests.at(-1)")=={'path':'claude-connect','model':model}
                page.locator('#arRun').click()
                dialog=page.locator('#arConfirmDialog')
                dialog.wait_for(state='visible')
                assert label in dialog.locator('#arConfirmModelNotice').inner_text()
                if model=='claude-opus-5-6':
                    assert '30-day data retention' in dialog.locator('#arConfirmModelNotice').inner_text()
                page.keyboard.press('Escape')
                dialog.wait_for(state='hidden')
                count+=1
            # Settings changes, provider switch, and cached preference remain synchronized.
            page.locator('#arMore').click()
            page.locator('#arSettings').click()
            settings.select_option('claude-haiku-5-5')
            page.wait_for_function("dpClaudeStatus.textContent.includes('Haiku 5.5 verified')")
            page.locator('#dpSettingsClose').click()
            assert selector.input_value()=='claude-haiku-5-5'
            page.locator('#arProvider').select_option('grok')
            assert not selector.is_visible() and page.locator('#grokModel').is_visible()
            page.locator('#grokModel').select_option('grok-4.7')
            page.locator('#arProvider').select_option('claude')
            assert selector.is_visible() and selector.input_value()=='claude-haiku-5-5'
            assert page.locator('#grokModel').input_value()=='grok-4.7'
            assert page.evaluate("mockResearchRequests.length")==5
            assert not errors,errors
            page.close()
    browser.close()
    print(f'PASS {count} model selection, access verification and confirmation cases across six layouts; zero paid requests.')
