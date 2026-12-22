"""Offline browser comparison of the Flowing Waves header. No live auth or provider access."""
import os
from pathlib import Path
from datetime import datetime
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = os.getenv('WAVES_BASE', '37bafba0aba8cf63a76cb017239e36448fe2ce51')
ORIGINAL = '980faf981a5300fdf9e6cdbe4531ffae771829b1'
CHANGED = ('index.html', 'assets/css/workspace.css')
ORIGIN = 'https://dewey999.github.io'
MOCK = """
const testUser={uid:'offline-preview',email:'preview@example.test'};
const testAuth={currentUser:testUser,onAuthStateChanged(fn){setTimeout(()=>fn(testUser),20)}};
const testRef={on(k,fn){setTimeout(()=>fn({val:()=>null}),10)},child(){return this},off(){},set(){return Promise.resolve()}};
window.firebase={initializeApp(){},auth:()=>testAuth,database:()=>({ref(){return testRef},goOffline(){},goOnline(){}})};
"""
GEOMETRY = """()=>{
 const box=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
 return Object.fromEntries(['.topbar','.topbar .dp-market','#dpMarketDate',
 '#proNav [data-pro=market]','#proNav [data-pro=journal]','.topbar .top-actions',
 '#dpConnectionSummary','#dpOverviewRefresh','#dpResearchWatchToggle','#profileMenu>summary',
 '#dpOverview'].map(s=>[s,box(document.querySelector(s))]));
}"""

def setup(browser, files):
    page = browser.new_page(viewport={'width':1600,'height':900}, color_scheme='light')
    requests, errors = [], []
    page.on('request',lambda r:requests.append((r.method,r.url)))
    page.on('pageerror', lambda err: errors.append(str(err)))
    def route(r):
        u=urlsplit(r.request.url)
        if u.hostname=='www.gstatic.com' and 'firebase' in u.path:
            r.fulfill(content_type='text/javascript',body=MOCK if 'firebase-app-' in u.path else '')
        elif u.netloc=='dewey999.github.io' and u.path.startswith('/dp-capital/'):
            p=u.path[len('/dp-capital/'):] or 'index.html'
            f=(ROOT/p).resolve()
            if ROOT not in f.parents or not f.is_file():
                r.abort()
            elif p in files:
                r.fulfill(content_type='text/css' if p.endswith('.css') else 'text/html',body=files[p])
            else:
                r.fulfill(path=f,content_type='text/javascript' if f.suffix=='.mjs' else None)
        elif u.hostname=='logoapi.sh':
            r.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><circle cx=".5" cy=".5" r=".42" fill="#717782"/></svg>')
        else:
            r.abort()
    page.route('**/*', route)
    page.clock.install(time=datetime.fromisoformat('2026-12-21T16:42:00+00:00'))
    page.goto(ORIGIN+'/dp-capital/')
    page.locator('body.dashboard-ready').wait_for(state='attached',timeout=8000)
    page.locator('.topbar #dpMarketDate').wait_for()
    page.wait_for_load_state('networkidle')
    # Keep the mock connection labels deterministic across two independent contexts.
    page.evaluate("""
      const text=Object.getOwnPropertyDescriptor(Node.prototype,'textContent');
      for (const id of ['dpOverviewLatest','dpConnectionIssue']) {
        const el=document.getElementById(id);
        Object.defineProperty(el,'textContent',{get(){return text.get.call(this)},set(){}});
      }
      window.mockHeaderLabels=(quote,issue)=>{
        text.set.call(document.getElementById('dpOverviewLatest'),quote);
        text.set.call(document.getElementById('dpConnectionIssue'),issue);
      };
      mockHeaderLabels('Quotes unavailable','Disconnected');
    """)
    return page, requests, errors

def appearance(page, mode, actual):
    page.locator('#profileMenu>summary').click()
    page.locator('#appearanceMenu [data-appearance='+mode+']').click()
    assert page.locator('html').get_attribute('data-mode')==actual

def settle(page):
    page.evaluate('() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')

def assert_match(a,b):
    for s,rect in a.items():
        assert all(abs(x-y)<.05 for x,y in zip(rect,b[s])), (s,rect,b[s])

def main():
    originals = {p:subprocess.check_output(['git','show',f'{BASE}:{p}'],cwd=ROOT) for p in CHANGED}
    with sync_playwright() as pw:
        browser_kind = os.getenv('WAVES_BROWSER','chromium')
        launch = {'executable_path':os.getenv('CHROMIUM'), 'args':['--no-sandbox']} if browser_kind=='chromium' else {}
        browser=getattr(pw,browser_kind).launch(**launch)
        a, a_req, a_err=setup(browser,originals)
        b, b_req, b_err=setup(browser,{})
        assert a.evaluate(GEOMETRY)==b.evaluate(GEOMETRY)
        # Cache-busting query string is the only request difference.
        def keys(items): return sorted((m,urlsplit(u).hostname,urlsplit(u).path) for m,u in items)
        assert keys(a_req)==keys(b_req),(a_req,b_req)
        start=len(b_req)
        for width in (1920,1600,1440,1280,1240,1239,1024,820,600,430,390):
            for p in (a,b):
                p.set_viewport_size({'width':width,'height':900})
            for workspace in ('market','journal'):
                for p in (a,b):
                    p.locator('#proNav [data-pro='+workspace+']').evaluate('(e)=>e.click()')
                    # Freeze the dated quote and widest ordinary provider label after switching.
                    p.evaluate("""
                      mockHeaderLabels('Latest quote · 12/21/2026, 11:59 PM','Partial connection');
                      scrollTo(0,0);
                    """)
                    settle(p)
                g=b.evaluate(GEOMETRY)
                assert_match(a.evaluate(GEOMETRY),g)
                art=b.locator('.dp-clock-wave-slot>svg')
                assert art.count()==2
                if width<1240:
                    assert not art.nth(0).is_visible() and not art.nth(1).is_visible()
                    continue
                if not art.nth(0).is_visible():
                    assert not art.nth(1).is_visible()
                    # The policy hides both if the computed symmetric slot is too narrow.
                    assert width<=1280
                    continue
                assert art.nth(1).is_visible()
                left,right=(art.nth(i).bounding_box() for i in (0,1))
                assert abs(left['width']-right['width'])<.05 and abs(left['y']-right['y'])<.05
                clock=g['#dpMarketDate']
                center=(g['.topbar'][0]+g['.topbar'][2]/2)
                assert abs(clock[0]+clock[2]/2-center)<.05
                assert abs(left['x']+left['width']/2+right['x']+right['width']/2-2*center)<.1,(width,workspace,left,right,g)
                assert left['x']>=max(g[k][0]+g[k][2] for k in ('#proNav [data-pro=market]','#proNav [data-pro=journal]'))+12
                assert left['x']+left['width']<=g['.topbar .dp-market'][0]-12
                assert right['x']>=g['.topbar .dp-market'][0]+g['.topbar .dp-market'][2]+12
                assert right['x']+right['width']<=g['.topbar .top-actions'][0]-12,(width,workspace,right,g)
        assert not any('wave' in urlsplit(u).path for _,u in b_req[start:])
        previews=os.getenv('WAVES_PREVIEW_DIR')
        for p in (a,b):
            p.set_viewport_size({'width':1600,'height':900})
            p.locator('#proNav [data-pro=market]').click()
        for p in (a,b):
            p.evaluate("""
              mockHeaderLabels('Quotes unavailable','Disconnected');
            """)
        original_files={p:subprocess.check_output(['git','show',f'{ORIGINAL}:{p}'],cwd=ROOT) for p in CHANGED}
        original, _, original_errors=setup(browser,original_files)
        settle(b)
        original_art=original.locator('.dp-clock-wave-left>svg').bounding_box()
        refined_art=b.locator('.dp-clock-wave-left>svg').bounding_box()
        width_ratio=refined_art['width']/original_art['width']
        height_ratio=refined_art['height']/original_art['height']
        assert 1.40<=width_ratio<=1.57, (width_ratio,original_art,refined_art)
        assert 1.20<=height_ratio<=1.30
        # Deliberately crowd the right gutter, then verify the observer restores it.
        b.evaluate("mockHeaderLabels('Latest quote · '+('long status '.repeat(38)),'Disconnected')")
        settle(b)
        b.locator('.dp-clock-wave-left>svg').wait_for(state='hidden',timeout=3000)
        b.evaluate("mockHeaderLabels('Quotes unavailable','Disconnected')")
        settle(b)
        try:
            b.locator('.dp-clock-wave-left>svg').wait_for(state='visible',timeout=3000)
        except Exception:
            print(b.evaluate(GEOMETRY), b.locator('.topbar').evaluate("(e)=>e.style.getPropertyValue('--dp-clock-wave-width')"))
            raise
        print(f'Art at 1600px: {original_art["width"]:.1f}×{original_art["height"]:.1f} → {refined_art["width"]:.1f}×{refined_art["height"]:.1f} CSS px')
        for mode in ('light','dark'):
            for p in (a,b,original):
                appearance(p,mode,mode)
                p.evaluate('scrollTo(0,0)')
            assert_match(a.evaluate(GEOMETRY),b.evaluate(GEOMETRY))
            if previews:
                for name,p in [('Refined',b),('Original',original)]:
                    # Real rendered dashboard header and overview, all in an offline fixture.
                    p.evaluate('scrollTo(0,0)')
                    p.screenshot(path=f'{previews}/{name}-{mode}.png',clip={'x':0,'y':0,'width':1600,'height':210},animations='disabled')
        appearance(b,'system','light')
        b.emulate_media(color_scheme='dark')
        b.wait_for_function("document.documentElement.dataset.mode==='dark'")
        assert b.locator('.dp-clock-wave-slot').first.evaluate('(e)=>getComputedStyle(e).color')=='rgb(205, 210, 219)'
        b.emulate_media(forced_colors='active')
        assert not b.locator('.dp-clock-wave-slot>svg').first.is_visible()
        b.emulate_media(forced_colors='none')
        for p in (a,b):
            p.locator('#dpConnectionSummary').click()
            assert p.locator('#dpConnectionMenu').evaluate('(e)=>e.open')
            p.locator('#dpConnectionSummary').click()
            p.locator('#v122CalendarTab').click()
            p.locator('#dpMarketCalendar .mc-day').first.wait_for(timeout=8000)
        assert a.locator('#dpMarketCalendar .mc-day').count()==b.locator('#dpMarketCalendar .mc-day').count()
        assert not a_err and not b_err and not original_errors,(a_err,b_err,original_errors)
        print(f'{browser_kind} {browser.version}: 22 desktop/compact workspace pairs, unchanged geometry and startup request set; symmetric/no-overlap; Light/Dark/Device, forced colors, connection control, and Calendar rendering passed.')
        browser.close()

if __name__=='__main__':
    main()
