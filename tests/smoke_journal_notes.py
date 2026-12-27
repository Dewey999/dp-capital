"""Mock Firebase Journal Notes smoke; no real account or provider traffic."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
MOCK = """
const user={uid:'mock',email:'example@example.test'};
const authMock={currentUser:user,onAuthStateChanged(fn){setTimeout(()=>fn(user),40)}};
const now=Date.now();
let data={accounts:{Main:{trades:[],notes:Object.fromEntries(Array.from({length:25},(_,i)=>['n'+i,{title:'Note '+i,body:'Example body '+i,category:'General',updatedAt:now-i*1000,createdAt:now-i*1000,revision:'r'+i,pinned:i===24}]))},Other:{}}};
let subscriber;
const snapshot=()=>({val:()=>structuredClone(data)});
function resolveTimestamp(v){if(v&&typeof v==='object'){if(v['.sv']==='timestamp')return Date.now();for(const key of Object.keys(v))v[key]=resolveTimestamp(v[key])}return v}
function ref(path=[]){return {child(k){return ref([...path,k])},on(k,fn){subscriber=fn;setTimeout(()=>fn(snapshot()),20)},off(){subscriber=null},set(){return Promise.resolve()},transaction(fn){let parent=data;for(const k of path.slice(0,-1))parent=parent[k]??={};const last=path.at(-1);const next=fn(structuredClone(parent[last]??null));if(next===undefined)return Promise.resolve({committed:false});parent[last]=resolveTimestamp(next);subscriber?.(snapshot());return Promise.resolve({committed:true,snapshot:{val:()=>structuredClone(parent[last])}})}}}
const dbMock=()=>({ref(){return ref()},goOffline(){},goOnline(){}});
dbMock.ServerValue={TIMESTAMP:{'.sv':'timestamp'}};
window.firebase={initializeApp(){},auth:()=>authMock,database:dbMock};
window.mockData=()=>data;
"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':900})
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    def route(r):
        u=urlsplit(r.request.url)
        if (u.hostname=='www.gstatic.com' and 'firebase' in u.path) or (u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/assets/vendor/firebase/')):
            r.fulfill(content_type='text/javascript',body=MOCK if 'firebase-app-' in u.path else '')
        elif u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/'):
            f=(ROOT/(u.path[len('/dp-capital/'):] or 'index.html')).resolve()
            if ROOT in f.parents and f.is_file():r.fulfill(path=f)
            else:r.abort()
        else:r.abort()
    page.route('**/*',route)
    page.goto('https://dewey999.github.io/dp-capital/')
    page.locator('body.dashboard-ready').wait_for()
    assert not page.evaluate("Boolean(window.dpNotesRefresh)")
    page.locator('#proNav [data-pro=journal]').click()
    assert page.locator('#positionsTab').get_attribute('aria-selected')=='true'
    assert page.locator('.journal-tabs button').all_text_contents()==['Open Positions','Trades','Expenses','Calendar','Notes']
    page.locator('#notesTab').click()
    page.get_by_role('button',name='New Note').wait_for()
    assert page.locator('.dp-note').count()==20
    assert page.locator('.dp-note strong').first.text_content()=='Note 0'
    for control in page.locator('.dp-notes-toolbar select').all():
        before=control.evaluate('e=>getComputedStyle(e).borderColor')
        control.hover()
        page.wait_for_timeout(250)
        assert control.evaluate('e=>getComputedStyle(e).borderColor')!=before
    year_select=page.get_by_role('combobox',name='Notes year')
    original_year=year_select.input_value()
    future=str(int(original_year)+1)
    year_select.select_option('add-year')
    page.locator('#dpDialogInput').fill(future)
    page.locator('#dpDialogOK').click()
    page.wait_for_function("(year)=>document.querySelector('[aria-label=\"Notes year\"]').value===year",arg=future)
    assert page.locator('.dp-note').count()==0
    assert page.evaluate("(year)=>mockData().manualYears.includes(year)",future)
    assert year_select.bounding_box()['width']<=80
    year_select.select_option('remove-year')
    page.locator('#dpDialogOK').click()
    page.wait_for_function("(year)=>!Array.from(document.querySelector('[aria-label=\"Notes year\"]').options).some(o=>o.value===year)",arg=future)
    assert year_select.input_value()==original_year
    assert page.locator('.dp-note').count()==20
    # Scrolling to the button can itself load the next page.
    page.locator('.dp-notes-list').evaluate('e=>e.scrollTop=e.scrollHeight')
    page.wait_for_function("document.querySelectorAll('.dp-note').length===25")
    assert page.locator('.dp-note').count()==25
    page.get_by_role('button',name='New Note').click()
    assert page.locator('#dpNoteEditor input:visible').count()==0
    assert page.locator('#dpNoteEditor textarea').evaluate('(e)=>e===document.activeElement')
    page.get_by_role('textbox',name='Note',exact=True).fill('<script>never execute</script>')
    page.locator('#dpNoteEditorStatus').get_by_text('Saved',exact=True).wait_for()
    page.get_by_role('button',name='Done',exact=True).click()
    page.get_by_text('<script>never execute</script>',exact=True).wait_for()
    note=page.locator('.dp-note').filter(has_text='never execute')
    created=note.locator('time').get_attribute('datetime')
    page.mouse.move(0,0)
    page.wait_for_timeout(200)
    border=note.evaluate("e=>getComputedStyle(e).borderColor")
    note.hover()
    page.wait_for_timeout(200)
    assert note.evaluate("e=>getComputedStyle(e).borderColor")!=border
    assert note.locator(".dp-note-tools button").count()==1
    assert note.get_by_role('button',name='Edit',exact=True).count()==0
    note.click()
    page.get_by_role('textbox',name='Note',exact=True).fill('Changed')
    page.get_by_role('button',name='Done',exact=True).click()
    note=page.locator('.dp-note').filter(has_text='Changed')
    assert note.locator('time').get_attribute('datetime')==created
    note.get_by_text('Changed',exact=True).wait_for()
    note.locator('.dp-note-open').press('Enter')
    page.keyboard.press('Escape')
    page.locator('#dpNoteEditor').wait_for(state='hidden')
    note.get_by_role('button',name='Delete note',exact=True).click()
    assert not page.locator('#dpNoteEditor').is_visible()
    page.locator('#dpDialogOK').click()
    note.wait_for(state='detached')
    page.locator('#accountSelect').select_option('Other')
    assert page.locator('.dp-note').count()==0
    page.locator('#accountSelect').select_option('Main')
    assert page.locator('.dp-note').count()==20
    page.get_by_role('combobox',name='Notes month').select_option('all')
    assert page.locator('.dp-note').count()==20
    for size in [{'width':390,'height':844},{'width':1440,'height':900}]:
        page.set_viewport_size(size)
        assert page.evaluate("Math.abs(document.querySelector('.dp-note').getBoundingClientRect().right-document.querySelector('.dp-notes-toolbar button').getBoundingClientRect().right)<1")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2")
    assert not errors,errors
    browser.close()
    print('Journal notes mock smoke passed')
