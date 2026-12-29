"""Mock-only calendar browser regression; no live dashboard/provider access."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
mock="""
const testUser={uid:'mock',email:'demo@example.test'};
const testAuth={currentUser:testUser,onAuthStateChanged(fn){setTimeout(()=>fn(testUser),80)}};
const testRef={on(k,fn){setTimeout(()=>fn({val:()=>null}),20)},child(){return this},off(){},set(){return Promise.resolve()}};
window.firebase={initializeApp(){},auth:()=>testAuth,database:()=>({ref(){return testRef},goOffline(){},goOnline(){}})};
"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1920,'height':1080})
    errors=[]; requests=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    def route(r):
        url=urlsplit(r.request.url)
        if 'market-calendar.' in url.path: requests.append(url.path)
        if (url.hostname=='www.gstatic.com' and 'firebase' in url.path) or (url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/assets/vendor/firebase/')):
            r.fulfill(content_type='text/javascript',body=mock if 'firebase-app-' in url.path else '')
        elif url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/'):
            f=(ROOT/(url.path[len('/dp-capital/'):] or 'index.html')).resolve()
            if ROOT in f.parents and f.is_file():
                if f.suffix=='.mjs': r.fulfill(path=f,content_type='text/javascript')
                else: r.fulfill(path=f)
            else:r.abort()
        else:r.abort()
    page.route('**/*',route)
    page.clock.install(time="2026-12-21T12:00:00Z")
    page.goto('https://dewey999.github.io/dp-capital/')
    page.locator('body.dashboard-ready').wait_for()
    assert not requests
    page.evaluate("""()=>{getWatchSymbols=()=>['SPY','TEST','QQQ'];dpHasFinn=()=>true;window.earnRequests=0;
      dpMarket=async (name,data)=>{if(name==='finn-earnings'){window.earnRequests++;return {ticker:data.target,from:data.from,to:data.to,events:[{date:data.from,hour:'amc'}]};}return {};};}""")
    page.locator('#v122CalendarTab').click()
    page.locator('#dpMarketCalendar .mc-day').first.wait_for()
    assert len(requests)==2,requests
    page.locator('#dpMarketCalendar .mc-event').filter(has_text='TEST earnings').wait_for()
    assert page.evaluate('earnRequests')==1
    page.locator('#dpMarketCalendar .mc-filter[data-category="macro"]').click()
    assert not page.locator('#dpMarketCalendar .mc-event[data-category="earnings"]').count()
    page.locator('#dpMarketCalendar [data-move="1"]').click()
    assert 'January 2027' in page.locator('#dpMarketCalendar h2').inner_text()
    page.locator('#dpMarketCalendar [data-today]').click()
    page.locator('#dpMarketCalendar .mc-filter[data-category="all"]').click()
    for mode in ['light','dark']:
        page.evaluate("(mode)=>document.documentElement.dataset.mode=mode",mode)
        page.mouse.move(0,0)
        agenda_style='''()=>[getComputedStyle(document.querySelector('#dpMarketCalendar .mc-agenda')).borderColor,
                           getComputedStyle(document.querySelector('#dpMarketCalendar .mc-event')).backgroundColor]'''
        before=page.evaluate(agenda_style)
        page.locator('#dpMarketCalendar .mc-event').first.hover()
        assert page.evaluate(agenda_style)==before
        for width in [1920,1024,390]:
            page.set_viewport_size({'width':width,'height':900})
            assert page.locator('#dpMarketCalendar .mc-grid').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2')
            calendar=page.locator('#dpMarketCalendar')
            grid=calendar.locator('.mc-grid').bounding_box()
            agenda=calendar.locator('.mc-agenda').bounding_box()
            for key in (['y','height'] if width>760 else ['x','width']):
                assert abs(grid[key]-agenda[key])<1,(width,grid,agenda)
            def assert_uniform(selector, dimension):
                sizes=calendar.locator(selector).evaluate_all(
                    '(els,key)=>els.map(e=>e.getBoundingClientRect()[key])',dimension)
                assert max(sizes)-min(sizes)<=1,(width,selector,dimension,sizes)
            assert_uniform('.mc-day','height')
            assert_uniform('.mc-day','width')
            assert_uniform('.mc-controls button, .mc-filter','height')
            assert calendar.locator('.mc-filter').evaluate_all('els=>els.every(e=>e.scrollWidth<=e.clientWidth && e.scrollHeight<=e.clientHeight)')
            if width>510:
                assert_uniform('.mc-filter','width')
    page.locator('#v122TechTab').click()
    assert page.locator('#dpMarketCalendar').is_hidden()
    page.locator('#v122CalendarTab').click()
    assert page.evaluate('earnRequests')==1
    assert not errors,errors
    browser.close()
print('Market Calendar mock smoke passed')
