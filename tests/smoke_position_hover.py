"""Offline Open Positions hover, expansion and focus checks using synthetic journal data."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
MOCK = """
const user={uid:'mock',email:'example@example.test'};
const authMock={currentUser:user,onAuthStateChanged(fn){setTimeout(()=>fn(user),40)}};
const data={accounts:{Main:{trades:[],openJournal:[
 {id:'p1',ticker:'TEST',type:'Call',expiration:'2026-12-31',strike:120,premium:1,contracts:1,openDate:'2026-12-24'},
 {id:'p2',ticker:'DEMO',type:'Put',expiration:'2026-12-31',strike:80,premium:2,contracts:1,openDate:'2026-12-24'}]}}};
const ref={on(k,fn){setTimeout(()=>fn({val:()=>structuredClone(data)}),20)},off(){},child(){return this},set(){return Promise.resolve()}};
window.firebase={initializeApp(){},auth:()=>authMock,database:()=>({ref:()=>ref,goOffline(){},goOnline(){}})};
"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    for width,height in [(1440,900),(390,844)]:
        page=browser.new_page(viewport={'width':width,'height':height})
        errors=[]
        page.on('pageerror',lambda err: errors.append(str(err)))
        def route(r):
            u=urlsplit(r.request.url)
            if (u.hostname=='www.gstatic.com' and 'firebase' in u.path) or (u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/assets/vendor/firebase/')):
                r.fulfill(content_type='text/javascript',body=MOCK if 'firebase-app-' in u.path else '')
            elif u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/'):
                p=(ROOT/(u.path[len('/dp-capital/'):] or 'index.html')).resolve()
                if ROOT in p.parents and p.is_file(): r.fulfill(path=p)
                else: r.abort()
            else: r.abort()
        page.route('**/*',route)
        page.goto('https://dewey999.github.io/dp-capital/')
        page.locator('body.dashboard-ready').wait_for()
        page.locator('#proNav [data-pro=journal]').click()
        toggle=page.locator("#positionRecords .dp-section-toggle")
        if toggle.get_attribute("aria-expanded")=="false": toggle.click()
        rows=page.locator('#openPositionsContainer > .position-card')
        rows.first.wait_for()
        assert rows.count()==2
        card=rows.first
        summary=card.locator('summary')
        summary.scroll_into_view_if_needed()
        def style(el): return el.evaluate("(e)=>{const s=getComputedStyle(e);return [s.backgroundImage,s.borderTopColor,s.color]}")
        for mode in ['light','dark','system']:
            page.emulate_media(color_scheme='dark' if mode=='system' else 'light')
            page.evaluate('(m)=>applyMode(m)',mode)
            page.mouse.move(0,0)
            before=style(card)
            other=style(rows.nth(1))
            size=card.bounding_box()
            summary.hover()
            hovered=style(card)
            assert hovered[0]!='none' and hovered[:2]!=before[:2], (width,mode,before,hovered)
            assert style(rows.nth(1))==other, (width,mode,'other row changed')
            assert card.bounding_box()==size, (width,mode,'geometry changed')
            page.mouse.move(0,0)
            assert style(card)==before
            summary.click()
            assert card.get_attribute('open') is not None
            page.mouse.move(0,0)
            assert style(card)[1]!=before[1]
            assert card.locator('.position-fields').is_visible()
            summary.click()
            assert card.get_attribute('open') is None
            page.keyboard.press('Tab')
            summary.focus()
            assert summary.evaluate("(e)=>e.matches(':focus-visible') && getComputedStyle(e).outlineStyle==='solid'")
            summary.press('Enter')
            assert card.get_attribute('open') is not None
            summary.press('Enter')
            assert card.get_attribute('open') is None
            print(width,mode,'PASS')
        assert not errors,errors
        page.close()
    browser.close()
