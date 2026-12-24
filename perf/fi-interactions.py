"""Mocked Company Information: use checked-in smoke setup, no provider/login, official production UI clicks."""
from pathlib import Path
import sys
h=Path(sys.argv[1]).resolve();root=Path(sys.argv[2]).resolve()
s=(h/'tests/smoke_fundamental.py').read_text()
def one(old,new):
 global s
 assert s.count(old)==1,old;s=s.replace(old,new)
one("ROOT=Path(__file__).resolve().parents[1]",f"ROOT=Path({str(root)!r})")
one("page.wait_for_timeout(700)","page.locator('body.dashboard-ready').wait_for()")
start=s.index(' # Explicit opening starts the SEC request.')
setup=s[:start]
code=r'''
 # Timing from trusted button's capture phase to first observed matching DOM and second real rAF.
 # No nominal provider delay; this is DOM integration cost, not time to fetch statements live.
 times={}; req0=page.evaluate('[fiRequests,fiFilingRequests]')
 assert req0==[0,0],req0
 page.evaluate("""()=>{window.fiMeasureClicks=[];document.addEventListener('click',e=>{window.fiClickTime=performance.now();},true)}""")
 def timed(selector,predicate,label):
    page.locator(selector).click(timeout=8000)
    value=page.evaluate("""async ()=>{const check=()=>@P@;const t=fiClickTime;const f=()=>new Promise(r=>requestAnimationFrame(r));const stop=performance.now()+7500;while(!check()){if(performance.now()>stop)throw new Error('condition timeout');await f();}await f();await f();return performance.now()-t;}""".replace("@P@", "("+predicate+")"))
    times.setdefault(label,[]).append(value)
 if page.locator('#earnPanel').is_visible(): initial='#fiLoad'
 else: initial='#earnOpen'
 timed(initial,"document.querySelector('#fiLoadStatus').textContent.includes('SEC statements: loaded') && document.querySelector('#fiLoadStatus').textContent.includes('Filing details: loaded')","cold-full")
 slots=page.locator('#earnPanel .fi-metric[data-fi-series]').evaluate_all("(es)=>es.map(e=>e.dataset.fiSeries)")
 assert len(set(slots))==8,slots
 for disclosure in ('fiStatementsDisclosure','fiHistoryDisclosure','fiSourcesDisclosure'):
    if not page.locator('#'+disclosure).evaluate('(e)=>e.open'):
        timed('#'+disclosure+' > summary',"document.getElementById('"+disclosure+"').open","disclosure")
 for i in range(4):
    timed('#earnClose',"document.querySelector('#earnPanel').hidden","close-expanded")
    timed('#earnOpen',"!document.querySelector('#earnPanel').hidden && document.querySelector('#fiLoadStatus').textContent.includes('cached')","reopen-expanded")
 for key in slots:
    sel='#earnPanel .fi-metric[data-fi-series="'+key+'"]'
    timed(sel, "document.querySelector('"+sel+"').getAttribute('aria-pressed')==='true'","metric-card")
 for key in ['annual','quarterly']*3:
    sel='[data-fi-period="'+key+'"]'
    timed(sel,"document.querySelector('"+sel+"').getAttribute('aria-pressed')==='true'","period")
 for tab,sel in [('journal','.container>.shell'),('market','#proApp')]*3:
    timed('[data-pro='+tab+']',"document.querySelector('"+sel+"').getBoundingClientRect().height>0","main-tab")
 req1=page.evaluate('[fiRequests,fiFilingRequests]')
 assert req1==[1,1] and not errors,(req1,errors)
 print(json.dumps({'timings':times,'cards':slots,'before':req0,'after':req1,'pageErrors':errors}))
 browser.close()
'''
exec(compile(setup+code,'fi-interactions.py','exec'),{'__name__':'__main__','__file__':str(h/'tests/smoke_fundamental.py')})
