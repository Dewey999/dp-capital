"""Disconnected UI test: price details require selection or keyboard focus, not hover."""
import os, re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = re.sub(r'<script\b[^>]*>.*?</script>', '', (ROOT / 'index.html').read_text(), flags=re.S|re.I)
RENDER = next(line for line in (ROOT/'assets/js/market-intelligence.js').read_text().splitlines() if line.startswith('function arLevelTips()'))
IDS = [prefix+side+suffix for side in ('Support','Resistance') for prefix,suffix in
       [('v113',''),('v114','Secondary'),('v116','Mid'),('v115','Major')]]

def route(r):
    u = urlsplit(r.request.url)
    path = (ROOT / (u.path.lstrip('/') or 'index.html')).resolve()
    if u.hostname != 'dp.test' or ROOT not in path.parents or not path.is_file():
        r.abort()
    elif path.name == 'index.html':
        r.fulfill(body=HTML, content_type='text/html')
    else:
        r.fulfill(path=path)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--no-sandbox'])
    for mode in ('light','dark','system'):
        page = browser.new_page(viewport={'width':1440,'height':1000}, color_scheme='dark' if mode=='system' else mode)
        page.route('**/*',route)
        page.goto('https://dp.test/')
        page.evaluate("""([mode,ids])=>{
            document.documentElement.dataset.mode=mode==='light'?'light':'dark';
            document.body.classList.add('dashboard-ready');
            for(const id of ['authGate','sessionSplash'])document.getElementById(id).style.setProperty('display','none','important');
            for(const id of ids){
                const e=document.getElementById(id);
                for(let p=e.parentElement;p;p=p.parentElement){p.hidden=false;if(p!==document.body&&p!==document.documentElement&&getComputedStyle(p).display==='none')p.style.setProperty('display','block','important')}
                e.textContent='$100.00';
                document.getElementById(id+'Status').textContent='Source anchors match · confirmation unverified';
            }
            window.$=id=>document.getElementById(id);
        }""",[mode,IDS])
        page.evaluate('()=>{'+RENDER+';arLevelTips();}')
        for id in IDS:
            level=page.locator('#'+id)
            level.scroll_into_view_if_needed()
            page.mouse.move(0,0)
            assert level.evaluate("e=>!e.closest('[title]') && e.getAttribute('aria-label').includes('confirmation unverified')")
            level.hover()
            assert level.evaluate("e=>getComputedStyle(e).cursor")=="pointer",(mode,id)
            assert level.evaluate("e=>getComputedStyle(e,'::after').content")=='none',(mode,id)
            level.click()
            assert 'confirmation unverified' in level.evaluate("e=>getComputedStyle(e,'::after').content"),(mode,id)
            level.click()
            assert level.evaluate("e=>getComputedStyle(e,'::after').content")=='none',(mode,id)
        page.close()
    browser.close()
print('24 support/resistance hover, explicit click and dismiss checks passed')
