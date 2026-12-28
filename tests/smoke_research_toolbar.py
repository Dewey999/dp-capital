"""Disconnected visual/interaction check of production toolbar markup and CSS."""
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = re.sub(r'<script\b[^>]*>.*?</script>', '', (ROOT / 'index.html').read_text(), flags=re.S|re.I)

def route(r):
    u = urlsplit(r.request.url)
    path = (ROOT / (u.path.lstrip('/') or 'index.html')).resolve()
    if u.hostname != 'dp.test' or ROOT not in path.parents or not path.is_file():
        r.abort()
    elif path.name == 'index.html':
        r.fulfill(body=HTML, content_type='text/html')
    else:
        r.fulfill(path=path)

def styles(e):
    return e.evaluate("""e=>{const s=getComputedStyle(e);return {
      background:s.backgroundColor,border:s.borderTopColor,chevron:s.backgroundImage,
      position:s.backgroundPosition,padding:s.paddingRight,appearance:s.appearance,
      hover:s.getPropertyValue('--row-hover').trim(),hoverBorder:s.getPropertyValue('--border-hover').trim(),
      width:e.offsetWidth,height:e.offsetHeight}}""")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--no-sandbox'])
    count=0
    for width,height in [(1440,900),(390,844)]:
        for mode in ('light','dark','system'):
            page=browser.new_page(viewport={'width':width,'height':height},color_scheme='dark' if mode=='system' else mode)
            page.set_default_timeout(4000)
            page.route('**/*',route)
            page.goto('https://dp.test/')
            page.evaluate("""mode=>{
              document.documentElement.dataset.mode=mode==='light'?'light':'dark';
              document.body.classList.add('dashboard-ready');
              const panel=document.querySelector('#arPanel');
              for(let e=panel;e;e=e.parentElement){e.hidden=false;if(e!==document.documentElement&&e!==document.body)e.style.setProperty('display','block','important')}
              for(const id of ['authGate','sessionSplash','v122Tech'])document.getElementById(id).style.setProperty('display','none','important');
              document.querySelector('#arHistory').hidden=false;
              document.querySelector('#arHistorySelect').replaceChildren(new Option('Saved reports',''),new Option('A long synthetic report title for truncation and close button testing','demo'));
              document.querySelector('#arRun').disabled=false;
              document.querySelector('#arRunLabel').textContent='Research TEST';
              document.querySelector('#grokRun').hidden=true;
            }""",mode)
            for grok in (False,True):
                page.evaluate("""g=>{arProvider.value=g?'grok':'claude';grokModelLabel.hidden=!g;claudeModelLabel.hidden=g;grokRun.hidden=!g;grokRun.disabled=false;arRun.hidden=g}""",grok)
                ids=['arProvider','arHistorySelect','arMore']+(['grokModel','grokRun'] if grok else ['claudeModel','arRun'])
                boxes={id:page.locator('#'+id).bounding_box() for id in ids}
                assert all(abs(b['height']-36)<.1 for b in boxes.values()),(width,mode,boxes)
                assert abs(boxes['arProvider']['width']-112)<.1,(width,mode,boxes)
                if width==1440:
                    assert max(b['y'] for b in boxes.values())-min(b['y'] for b in boxes.values())<.1,(mode,boxes)
                # Wrapped rows must not overlap; each control remains within its toolbar.
                for a,x in boxes.items():
                    for b,y in boxes.items():
                        if a==b:continue
                        assert min(x['x']+x['width'],y['x']+y['width'])<=max(x['x'],y['x'])+.1 or min(x['y']+x['height'],y['y']+y['height'])<=max(x['y'],y['y'])+.1,(width,mode,boxes)
                for id in ids:
                    e=page.locator('#'+id)
                    page.mouse.move(0,0)
                    page.wait_for_timeout(200)
                    before=styles(e)
                    if id in ('arProvider','arHistorySelect','grokModel','claudeModel'):
                        assert before['appearance']=='none' and before['position']=='calc(100% - 12px) 50%' and before['padding']=='32px' and before['chevron']!='none',(width,mode,id,before)
                    e.hover(position={'x':4,'y':5})
                    page.wait_for_timeout(200)
                    after=styles(e)
                    assert before['border']!=after['border'],(width,mode,id,before,after)
                    assert before['background']!=after['background'],(width,mode,id,before,after)
                    assert before['chevron']==after['chevron'] and before['width']==after['width'] and before['height']==after['height']
                    e.hover(position={'x':before['width']-4,'y':before['height']-5})
                    page.wait_for_timeout(200)
                    assert styles(e)['border']==after['border'],(width,mode,id)
                    count+=1
                # Native dropdowns remain keyboard operable; styling must not obscure the close control.
                sel=page.locator('#arHistorySelect')
                sel.focus()
                sel.press('ArrowDown')
                assert sel.input_value()=='demo'
                page.evaluate("arHistoryClose.hidden=false")
                s=styles(sel);assert s['position']=='calc(100% - 38px) 50%' and s['padding']=='58px',s
                close=page.locator('#arHistoryClose')
                close.hover()
                assert close.evaluate("e=>document.elementFromPoint(e.getBoundingClientRect().x+14,e.getBoundingClientRect().y+14)===e || e.contains(document.elementFromPoint(e.getBoundingClientRect().x+14,e.getBoundingClientRect().y+14))")
                page.evaluate("arHistoryClose.hidden=true")
                sel.select_option('')
                page.locator('#arMore').click()
                assert page.locator('#arActions').evaluate("e=>e.matches(':popover-open')")
                page.keyboard.press('Escape')
                assert not page.locator('#arActions').evaluate("e=>e.matches(':popover-open')")
                assert page.locator('#arTools').evaluate("e=>e.scrollWidth<=e.clientWidth+1")
                if width==1440:
                    page.mouse.move(0,0)
                    page.wait_for_timeout(200)

                    page.locator('#arTools').screenshot(path=f"/tmp/dp-toolbar-{mode}-{'Grok' if grok else 'Claude'}.png")
            page.close()
    browser.close()
    print(f'PASS {count} toolbar control hover/alignment checks, 12 provider/layout combinations.')
