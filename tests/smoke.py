"""Isolated mock sign-in and page routing with Playwright. No provider traffic."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlsplit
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
 page=browser.new_page()
 errors=[]
 page.on('pageerror',lambda err:errors.append(str(err)))
 def route(r):
    url=urlsplit(r.request.url)
    if (url.hostname=='www.gstatic.com' and 'firebase' in url.path) or (url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/assets/vendor/firebase/')):
        r.fulfill(content_type='text/javascript',body=mock if 'firebase-app-' in url.path else '')
    elif url.hostname=='dewey999.github.io' and url.path.startswith('/dp-capital/'):
        f=(ROOT/(url.path[len('/dp-capital/'):] or 'index.html')).resolve()
        if ROOT in f.parents and f.is_file():r.fulfill(path=f)
        else:r.abort()
    else:
        if 'engineProgress' in r.request.url:errors.append('study traffic')
        r.abort()
 page.route('**/*',route)
 page.add_init_script('Date.now=()=>Date.parse("2026-12-14T15:00Z")')
 page.goto('https://dewey999.github.io/dp-capital/')
 page.wait_for_timeout(700)
 assert not errors,errors
 assert page.locator('body.dashboard-ready').count()
 assert page.locator('#proNav button').count()==2
 assert page.evaluate('dpCloudRenderPending===true'), 'Hidden journal should be deferred'
 assert page.locator('link[rel=icon]').get_attribute('href')=='assets/dp-favicon.svg?v=1'
 for tab,sel in [('journal','.container>.shell'),('market','#proApp')]:
    page.locator('#proNav [data-pro='+tab+']').click(timeout=3000)
    assert page.locator(sel).is_visible()
    if tab=='journal':
        assert page.evaluate('dpCloudRenderPending===false'), 'Journal should render on first open'
 assert not errors,errors
 page.evaluate("""()=>{
  const data=dpExchange.expectedCompleted(Date.now(),210).map((date,i)=>{
   const p=100+.03*i+5*Math.sin(i/5)+1.5*Math.sin(i*1.7);
   return {date,open:p,high:p+1,low:p-1,close:p,volume:1e6};
  });
  const price=data.at(-1).close;
  window.recorded=[];
  const native=window.Worker;
  window.Worker=class extends native {
   constructor(...args){super(...args);this.addEventListener("message",e=>window.recorded.push(e.data.ok));}
  };
  dpHasFinn=()=>true;dpHasKeys=()=>true;
  dpMarket=async function(name){
   if(name==='finn-search')return new Promise(resolve=>{window.nameRequests=(window.nameRequests||0)+1;window.finishName=()=>resolve({candidates:[{ticker:'TEST',company:'Synthetic Company'}]})});
   if(name==='market')return {bars:data,ticker:'TEST',historySource:'Alpaca SIP daily',fetchedAt:new Date(Date.now()).toISOString()};
   if(name==='intraday')return {ticker:'TEST',day:'2026-12-14',source:'Alpaca SIP',bars:Array.from({length:6},(_,i)=>({time:new Date(Date.parse('2026-12-14T14:30Z')+i*300000).toISOString(),open:price+i*.1,high:price+i*.1+1,low:price+i*.1-1,close:price+i*.1+.2,volume:1000}))};
   if(name==='finn-valuation'){window.valuationRequests=(window.valuationRequests||0)+1;return {ticker:'TEST',source:'Finnhub',marketCapUsd:3470000000000,peTtm:32.5,peBasis:'peTTM',forwardEps:4};}
   if(name==='finn-quotes')return {quotes:{TEST:{source:'Finnhub stock quote',price,previousClose:price,asOf:new Date(Date.now()).toISOString()}}};
   return {};
  };
  const input=document.querySelector('#paTarget');
  input.value='TEST';input.dispatchEvent(new Event('input'));
  document.querySelector('#paFetch').click();
 }""")
 page.wait_for_function('window.recorded.includes(true)',timeout=8000)
 # Complete data and calculations before the optional company lookup returns.
 page.wait_for_function("typeof window.finishName === 'function'",timeout=3000)
 page.evaluate("window.finishName()")
 page.wait_for_function("document.getElementById('dpStockTitle').textContent==='TEST · Synthetic Company'",timeout=2000)
 assert not errors,errors
 assert page.evaluate('window.nameRequests===1')
 # Company information is request-only. Exercise both real controls.
 assert page.locator('#earnPanel').is_hidden()
 page.locator('#earnOpen').click()
 page.locator('#earnPanel').wait_for(state='visible',timeout=5000)
 page.locator('#earnClose').click()
 page.locator('#earnPanel').wait_for(state='hidden')
 page.locator('#dpPcCanvas').wait_for(state='visible')
 page.wait_for_function("document.querySelector('#dpPcEmpty').hidden && document.querySelector('#dpPcReadout').textContent.includes('O ')",timeout=6000)
 assert page.locator('#dpPrPrev').text_content()!='—'
 assert page.locator('#dpPrDayHigh').text_content()!='—'
 assert page.locator('#dpPrYearTrack').is_visible()
 page.wait_for_function("document.getElementById('dpValCap').textContent==='$3.47T'")
 assert page.locator('#dpValTrailing').text_content()=='32.5×'
 assert page.locator('#dpValForward').count()==0
 assert page.locator('#dpPriceRefs > .dp-pr-cell').count()==4
 assert page.locator('#dpPriceRefs > #dpValuation').count()==1
 assert page.evaluate('window.valuationRequests===1')
 for viewport in ({'width':1920,'height':1080},{'width':390,'height':844}):
    page.set_viewport_size(viewport)
    page.wait_for_timeout(200)
    assert page.locator('#dpLocalAnalysis .dp-ti-cell:visible').count()==5
    assert page.locator('#dpLocalAnalysis summary, #dpBacktest').count()==0
    assert page.locator('#dpTIRSI').text_content()!='—'
    assert page.locator('#dpPcCanvas').bounding_box()['width']>100
    assert 180 <= page.locator('#dpPcCanvas').bounding_box()['height'] <= 300, 'Compact canvas must not grow with grid or intrinsic bitmap size'
    if viewport['width']==1920:
        assert abs(page.locator('.dp-ir-support').bounding_box()['height']-page.locator('#dpPriceChart').bounding_box()['height'])<2
        assert abs(page.locator('.dp-ir-resistance').bounding_box()['height']-page.locator('#dpPriceChart').bounding_box()['height'])<2
        assert page.locator('.dp-struct-distance').count()==8
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth+2")
    assert page.locator('#dpValuation').is_visible()
    assert page.locator('#dpValuation').evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    assert page.locator('#dpPriceRefs').evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    assert page.locator('.dp-pr-summary').evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    if viewport['width']==1920:
        boxes=[e.bounding_box() for e in page.locator('#dpPriceRefs > .dp-pr-cell').all()]
        assert all(a['x']+a['width']<=b['x']+1 for a,b in zip(boxes,boxes[1:]))
    assert page.locator('#dpValuation').bounding_box()['y']<page.locator('#dpPcCanvas').bounding_box()['y']
 page.set_viewport_size({'width':1920,'height':1080})
 page.wait_for_timeout(200)
 box=page.locator('#dpPcCanvas').bounding_box()
 assert page.locator('body [title]:not([title=""]),svg title,#dpMaButton').count()==0
 page.locator('#dpPcCanvas').hover(position={'x':84,'y':box['height']*.3})
 page.locator('#dpPcHoverPrice').wait_for(state='visible')
 page.locator('#dpPcHoverTime').wait_for(state='visible')
 assert page.locator('#dpPcReset').is_disabled()
 assert page.locator('#dpPcHoverPrice').evaluate("el=>el.scrollWidth<=el.clientWidth+1")
 assert page.locator('#dpPcHoverPrice').evaluate("el=>Math.abs(el.getBoundingClientRect().top+el.getBoundingClientRect().height/2-el.parentElement.getBoundingClientRect().top-parseFloat(el.style.top))<1")
 if page.locator('#dpPcLivePrice').is_visible():
    hover=page.locator('#dpPcHoverPrice').bounding_box();live=page.locator('#dpPcLivePrice').bounding_box()
    assert abs(hover['x']-live['x'])<1 and abs(hover['width']-live['width'])<1
 readout=page.locator('#dpPcHoverReadout')
 assert readout.is_visible() and 'O $' in readout.text_content()
 assert readout.bounding_box()['y']+readout.bounding_box()['height']<=box['y']
 assert page.locator('#dpPcCanvas').bounding_box()==box
 first=page.locator('#dpPcHoverPrice').text_content()
 page.locator('#dpPcCanvas').hover(position={'x':84,'y':box['height']*.5})
 page.wait_for_function('(first)=>document.querySelector("#dpPcHoverPrice").textContent!==first',arg=first)
 page.locator('#dpPcCanvas').hover(position={'x':84,'y':(box['height']-22)*.9})
 page.locator('#dpPcHoverVolume').wait_for(state='visible')
 assert page.locator('#dpPcHoverVolume').text_content()=='Volume: 1,000'
 # Beyond the six mock bars, only the horizontal price guide should remain.
 for mode in ('Candles','Line'):
    page.locator('[data-pc-type]',has_text=mode).click()
    page.locator("#dpPcCanvas").hover(position={"x":84,"y":box["height"]*.3})
    page.locator("#dpPcHoverTime").wait_for(state="visible",timeout=2000)
    assert page.locator("#dpPcHoverPrice").text_content()==first
    for horizontal,fraction in ((.75,.3),(.75,.5),(.99,.3),(.99,.5)):
       page.locator('#dpPcCanvas').hover(position={'x':box['width']*horizontal,'y':box['height']*fraction})
       page.wait_for_function('''first=>{
         const tag=document.querySelector('#dpPcHoverPrice');
         return document.querySelector("#dpPcHoverTime").hidden && !tag.hidden && (tag.textContent===first.value)===first.same;
       }''',arg={'value':first,'same':fraction==.3})
       assert readout.is_hidden() and page.locator('#dpPcHoverTime').is_hidden()
       assert page.locator('#dpPcHoverVolume').is_hidden()
 page.locator('#dpPcType').click()
 page.locator('#dpPcType').hover()
 page.locator('#dpPcHoverPrice').wait_for(state='hidden')
 assert page.locator('#dpPcHoverVolume').is_hidden()
 assert page.locator('#dpPcSource').is_hidden()
 assert page.locator('#dpPrDayLow').evaluate('(el)=>getComputedStyle(el).color')!=page.locator('#dpPrDayHigh').evaluate('(el)=>getComputedStyle(el).color')
 # The mock omits the newly opened session and returns five full prior sessions.
 page.evaluate("""()=>{
  window.weekCalls=0;
  const original=dpMarket;
  dpMarket=async function(name,body,...rest){
   if(name!=='intraday'||body.chartVersion!=='week-v1')return original(name,body,...rest);
   window.weekCalls++;
   const bars=dpExchange.expectedCompleted(Date.now(),5).flatMap((day,j)=>
    Array.from({length:13},(_,k)=>{
     const i=j*13+k,open=102+Math.sin(i/3)+.05*i,close=open+.35*Math.sin(i);
     return {date:new Date(dpExchange.hours(day).open+k*1800000).toISOString(),open,close,
       high:Math.max(open,close)+.2,low:Math.min(open,close)-.2,volume:1000+500*Math.cos(i)};
    }));
   return {ticker:'TEST',chartVersion:'week-v1',intervalMinutes:30,feed:dpCredentials().feed,adjustment:'split',bars};
  };
 }""")
 page.locator('[data-pc-period="1W"]').click()
 page.wait_for_function("document.querySelector('#dpPcDeveloping').textContent==='30m ET'",timeout=3000)
 for width in (1920,390):
    page.set_viewport_size({'width':width,'height':900})
    page.mouse.move(2,2)
    page.wait_for_timeout(200)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
    assert '2026-12-07 – 2026-12-11' in page.locator('#dpPcStamp').text_content()
    page.locator('#dpPcCanvas').focus()
    page.keyboard.press('ArrowLeft')
    page.wait_for_function("document.querySelector('#dpPcHoverTime').textContent.includes(' ET')",timeout=2000)
    page.locator('#dpPcType').hover()
    page.locator('[data-pc-period="1W"]').click()
 assert page.evaluate("weekCalls===1")
 page.set_viewport_size({'width':1920,'height':1080})
 # Inspect actual canvas text, excluding crosshair/live-price DOM tags.
 page.evaluate("""()=>{
   const canvas=document.querySelector('#dpPcCanvas'),ctx=canvas.getContext('2d');
   window.axisLabels=[];
   window.axisFrame={id:0};
   const clear=ctx.clearRect,fill=ctx.fillText;
   ctx.clearRect=function(...args){
    axisLabels=[];
    axisFrame={id:axisFrame.id+1,width:canvas.clientWidth,height:canvas.clientHeight,viewport:innerWidth,
      period:document.querySelector('[data-pc-period][aria-pressed=true]')?.dataset.pcPeriod,
      scope:window.axisChartScope??null};
    return clear.apply(this,args);
   };
   ctx.fillText=function(text,x,y,...args){
    if(typeof text==='string'&&text.startsWith('$')&&x===canvas.clientWidth-6)axisLabels.push({text,y});
    return fill.call(this,text,x,y,...args);
   };
 }""")
 for width in (1920,390):
    page.set_viewport_size({'width':width,'height':900})
    for period in ('1D','1W','1M','3M','6M','YTD','1Y','MAX'):
        page.locator('[data-pc-period="'+period+'"]').click()
        page.wait_for_timeout(80)
        labels=page.evaluate('axisLabels')
        assert (1 if period=='1D' else 3)<=len(labels)<=6, (width,period,labels)
        assert all(float(r['text'][1:])*100%1<1e-7 or abs(float(r['text'][1:])*100%1-1)<1e-7 for r in labels),labels
        assert len({r['text'] for r in labels})==len(labels),labels
        assert all(b['y']-a['y']>=17 for a,b in zip(labels,labels[1:])),labels
 page.set_viewport_size({'width':1920,'height':1080})
 page.locator('[data-pc-period="1M"]').click()
 page.wait_for_function("document.querySelector('#dpPcSource').textContent.includes('Daily history')")
 assert page.locator('#dpPcReset').is_disabled()
 page.locator('#dpPcCanvas').focus()
 page.keyboard.press('+')
 page.wait_for_function("!document.querySelector('#dpPcReset').disabled")
 page.locator('#dpPcReset').click()
 assert page.locator('#dpPcReset').is_disabled()
 page.locator('#dpPcLine').click()
 assert page.locator('#dpPcLine').get_attribute('aria-pressed')=='true'
 page.locator('#dpPcExpand').click()
 assert page.locator('#dpPriceChart').evaluate("(el)=>el.classList.contains('dp-pc-expanded')")
 page.keyboard.press('Escape')
 assert not page.locator('#dpPriceChart').evaluate("(el)=>el.classList.contains('dp-pc-expanded')")
 page.locator('[data-sl-preset="next-week"]').click()
 page.wait_for_function("""document.querySelector('#dpSLQuant').textContent.includes('Structural strike references')""",timeout=6000)
 assert not errors,errors
 assert page.evaluate('window.recorded.includes(true)'),page.evaluate('window.recorded')
 summary=page.locator('#dpSLQuant').text_content()
 assert 'Structural strike references' in summary,summary
 assert page.locator('.dp-sl-otm').count()==6
 assert all(not x for x in page.locator('.dp-sl-otm').all_text_contents())
 assert page.locator('[data-sl-preset="next-week"]').get_attribute('aria-pressed')=='true'
 for preset,d in [('next-day',1),('this-week',4),('next-week',10),('monthly',32)]:
    page.locator(f'[data-sl-preset="{preset}"]').click()
    page.wait_for_function(f"document.querySelector('#dpSLQuant').textContent.includes(' · {d}D · ')",timeout=8000)
    assert page.locator(f'[data-sl-preset="{preset}"]').get_attribute('aria-pressed')=='true'
    assert all(x!='—' for x in page.locator('.dp-sl-choice strong').all_text_contents())
 page.locator('#dpSLCalendar').click()
 assert page.locator('#dpSLDatePicker').is_hidden()
 page.locator('#dpSLDateToggle').click()
 assert page.locator('[data-sl-date="2026-12-25"]').is_disabled()
 assert page.locator('[data-sl-date="2026-12-19"]').is_disabled()
 assert page.locator('[data-sl-date="2026-12-14"]').is_disabled()
 page.locator('#dpSLMonthNext').click()
 assert 'January 2027' in page.locator('#dpSLMonthLabel').text_content()
 assert page.locator('[data-sl-date="2027-01-01"]').is_disabled()
 page.locator('#dpSLMonthPrev').click()
 page.locator('[data-sl-date="2026-12-23"]').click()
 assert page.locator('#dpSLDatePicker').is_hidden()
 assert page.locator('#dpSLDateValue').text_content()=='12/23/2026'
 page.locator('#dpSLDateApply').click()
 page.wait_for_function("document.querySelector('#dpSLQuant').textContent.includes(' · 9D · ')")
 assert page.locator('#dpSLCalendarDte').text_content()=='9 DTE'
 assert page.locator('#dpSLCalendar').get_attribute('aria-pressed')=='true'
 # Exercise range display independently so synthetic extremes do not affect engine tests.
 page.evaluate("""()=>{
  const now=new Date(Date.now()).toISOString(),history=[{date:'2026-12-11',open:130,high:150,low:120,close:130,volume:1000}];
  window.testRangeQuote=price=>DPPriceChart.sync({scope:'range-display-test',ticker:'TEST',history,quote:{price,asOf:now},canLoad:false});
  testRangeQuote(110);
 }""")
 assert page.locator('#dpPrYearTrack').is_visible()
 assert page.locator('#dpPrYearTrack').get_attribute('data-marker')=='below'
 assert 'below range' in page.locator('#dpPrYearLabel').text_content()
 page.evaluate('testRangeQuote(160)')
 assert page.locator('#dpPrYearTrack').is_visible()
 assert page.locator('#dpPrYearTrack').get_attribute('data-marker')=='above'
 page.evaluate('testRangeQuote(NaN)')
 assert page.locator('#dpPrYearTrack').is_visible()
 assert page.locator('#dpPrYearTrack').get_attribute('data-marker')=='unavailable'
 # Exercise progressively wider price ranges using independent synthetic bars.
 # While this subtest owns the chart scope, the ordinary 15s workspace/Worker
 # refresh may not replace its synthetic history. Integration above is untouched.
 page.evaluate("""()=>{
  const fixtureScope='monthly-axis-test',sync=DPPriceChart.sync;
  window.axisChartInterference=[];
  const wrapped=function(input){
   if(input.scope!==fixtureScope){
    axisChartInterference.push({scope:input.scope,rows:input.history?.length??0});
    return;
   }
   window.axisChartScope=input.scope;
   return sync.call(this,input);
  };
  DPPriceChart.sync=wrapped;
  const dates=dpExchange.expectedCompleted(Date.now(),210);
  const history=dates.map((date,i)=>{const price=i<80?160+60*Math.sin(i/7):i<189?145+32*Math.sin(i/7):116+(i-189)*1.6;return {date,open:price,close:price+1,low:price-2,high:price+3,volume:1000};});
  DPPriceChart.sync({scope:fixtureScope,ticker:'TEST',history,quote:null,canLoad:false});
 }""")
 def wait_axis(previous,width,period):
    page.wait_for_function("""
      ({previous,width,period})=>{
       const frame=window.axisFrame,c=document.querySelector('#dpPcCanvas');
       return frame.id>previous && frame.scope==='monthly-axis-test' && frame.period===period &&
              frame.viewport===width && frame.width===c.clientWidth && frame.height===c.clientHeight &&
              frame.width>100 && frame.height>=180 &&
              document.querySelector('#dpPcSource').textContent.includes('Daily history') &&
              document.querySelector('#dpPcReadout').textContent.includes('O ');
      }""",arg={'previous':previous,'width':width,'period':period},timeout=5000)
 for width in (1920,390):
    page.set_viewport_size({'width':width,'height':900})
    for period in ('1M','3M','6M','YTD','1Y','MAX'):
        previous=page.evaluate('axisFrame.id')
        page.locator('[data-pc-period="'+period+'"]').click()
        page.mouse.move(2,2)
        wait_axis(previous,width,period)
        labels=page.evaluate('axisLabels')
        assert 4<=len(labels)<=6,(width,period,labels)
        assert all(b['y']-a['y']>=17.9 for a,b in zip(labels,labels[1:])),labels
    # Click at a static tick's vertical coordinate. Static grid labels must stay.
    before=page.evaluate('axisLabels')
    previous=page.evaluate('axisFrame.id')
    box=page.locator('#dpPcCanvas').bounding_box()
    page.locator('#dpPcCanvas').click(position={'x':box['width']*.3,'y':before[1]['y']})
    page.locator('#dpPcHoverPrice').wait_for(state='visible')
    wait_axis(previous,width,'MAX')
    assert page.evaluate('axisLabels')==before
    tag=page.locator('#dpPcHoverPrice').bounding_box()
    grid_left=page.evaluate("""()=>{const c=document.querySelector('#dpPcCanvas'),ctx=c.getContext('2d');ctx.save();ctx.font='11px system-ui';const width=Math.max(...axisLabels.map(t=>ctx.measureText(t.text).width));ctx.restore();return c.getBoundingClientRect().right-6-width;}""")
    assert tag['x']+tag['width']<grid_left
    readout=page.locator('#dpPcHoverReadout')
    assert readout.is_visible() and 'O $' in readout.text_content()
    assert readout.bounding_box()['y']+readout.bounding_box()['height']<=box['y']
    assert readout.evaluate("el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1")
    page.locator('#dpPcType').hover()
    page.wait_for_timeout(80)
    assert readout.is_hidden()
    assert page.locator('#dpPcCanvas').bounding_box()==box
 # Simulate a watchlist burst with distinct synthetic provider snapshots.
 page.evaluate("""()=>{
  window.headerCalls=[];
  const original=dpMarket;
  dpMarket=async(name,body,...rest)=>{
   const ticker=body.target;
   if(name==='market'||name==='intraday')return {...await original(name,body,...rest),ticker};
   if(name==='finn-search')return {candidates:[]};
   if(name==='finn-quotes')return {quotes:{}};
   if(!['finn-earnings','finn-valuation'].includes(name))return original(name,body,...rest);
   headerCalls.push([ticker,name]);
   const n=ticker.charCodeAt(1)-64;
   return name==='finn-earnings'?{...body,ticker,events:[{date:new Date(Date.parse(body.from)+n*86400000).toISOString().slice(0,10)}]}:
    {ticker,source:'Finnhub',marketCapUsd:n*1e9,peBasis:'peTTM',peTtm:n};
  };
  window.switchHeader=t=>{
   const input=document.getElementById('paTarget');
   input.value=t;input.dispatchEvent(new Event('input'));
   document.getElementById('paFetch').click();
  };
 }""")
 for c in 'ABCDEFGHIJKLMNOPQRST':
    page.evaluate('t=>switchHeader(t)','Z'+c)
    page.wait_for_function("!document.getElementById('paFetch').disabled",timeout=2000)
 page.locator('#dpQualityReasons').wait_for(state='visible',timeout=5000)
 assert page.locator('#dpQualityReasons').text_content()=='Last close only · Live price unverified'
 assert 'Historical close basis' in page.locator('#dpQualityQuick').evaluate('el=>el.ariaDescription')
 for symbol,n in [('ZT',20),('ZA',1),('ZT',20)]:
    if symbol!=page.locator('#paTarget').input_value():
        page.evaluate('t=>switchHeader(t)',symbol)
    page.wait_for_function("""n=>document.getElementById('dpValCap').textContent==='$'+n+'B' &&
      document.getElementById('dpValTrailing').textContent===n+'×' &&
      document.getElementById('dpHeaderEarnNoteText').textContent.startsWith(n+' day')""",arg=n,timeout=4000)
 for fund in ['SPY','QQQ']:
    page.evaluate('t=>switchHeader(t)',fund)
    page.wait_for_function("!document.getElementById('paFetch').disabled",timeout=2000)
    page.wait_for_timeout(600)
    assert page.locator('#dpHeaderEarnings').is_hidden()
    assert page.locator('#dpValuation').is_hidden()
    assert page.locator('#dpStockPrice').is_visible()
 page.evaluate("switchHeader('ZA')")
 page.wait_for_function("document.getElementById('dpValCap').innerText==='$1B'",timeout=3000)
 assert page.locator('#dpHeaderEarnings').is_visible()
 assert sorted(page.evaluate('headerCalls'))==sorted([[t,path] for t in ('ZA','ZT') for path in ('finn-earnings','finn-valuation')])
 page.locator("#v122ArTab").click(timeout=3000)

 assert page.locator("#arRun").is_visible()
 assert page.locator("#grokModel").is_hidden()
 assert page.locator("#grokKey").is_hidden()
 assert page.locator("#grokRun").is_hidden()
 page.select_option('#arProvider','grok')
 assert page.locator('#arRun').is_hidden()
 assert page.locator('#grokRun').is_visible()
 assert page.locator('#grokModel').is_visible()
 assert not errors,errors
 print('Dashboard, mock auth, navigation, worker, structural strikes and closed expiration passed')
 page.goto('https://dewey999.github.io/dp-capital/?grokTrial=1')
 page.wait_for_selector('body.dashboard-ready',timeout=6000)
 page.locator('#v122ArTab').click(timeout=4000)
 page.select_option('#arProvider','grok')
 page.click('#arMore')
 page.locator('#arSettings').click(timeout=3000)
 assert page.locator('#grokKey').is_visible()
 assert page.locator('#grokModel').input_value()=='grok-4.3'
 assert page.locator('#grokModel option').count()==2
 page.evaluate("""()=>{
   window.probeCalls=[];
   dpApi=async(path,options)=>{
     probeCalls.push([path,JSON.parse(options.body)]);
     return Response.json({verified:true,model:'grok-4.3'});
   };
 }""")
 assert page.locator('#dpGrokTop').get_attribute('data-state')=='off'
 page.fill('#grokKey','xai-synthetic-example')
 assert page.locator('#dpGrokTop').get_attribute('data-state')=='limited'
 page.locator('#grokCheck').click(timeout=3000)
 page.wait_for_function("document.querySelector('#grokKeyStatus').textContent.includes('Connected')",timeout=3000)
 assert page.evaluate('probeCalls')==[['grok-connect',{'model':'grok-4.3','grokKey':'xai-synthetic-example'}]]
 assert page.locator('#dpGrokTop').get_attribute('data-state')=='on'
 page.click('#grokClear')
 assert not errors,errors
 print('Unified research and model check passed')
 page.keyboard.press('Escape')
 page.evaluate("""()=>{
   const quote={symbol:'ABC',price:100,asOf:'2026-12-14T15:00:00.000Z',source:'Finnhub stock quote',session:'regular'};
   const report=provider=>({snapshot:{ticker:'ABC'},result:{provider,model:provider==='grok'?'grok-4.3':'claude-haiku-5-5',
     referenceQuote:quote,referenceStatus:'verified',asOf:provider==='grok'?quote.asOf:'2026-12-14T14:00:00Z',
     report:{quote,headline:provider+' example',summary:'Mock report',sources:[],displayLevels:[]}}});
   window.removed=[];
   function historyRef(path){
     let listen;
     return {child(k){return historyRef([...path,k])},off(){},
       on(_,fn){listen=fn;fn({val:()=>({initialized:true,reports:{rsame:report(path[0]==='grokResearchHistory'?'grok':'claude')}})})},
       async remove(){removed.push(path)}};
   }
   testRef.child=k=>historyRef([k]);
   const input=document.querySelector('#paTarget');input.value='ABC';input.dispatchEvent(new Event('input'));
 }""")
 page.wait_for_selector('#arHistorySelect',timeout=3000)
 assert page.locator('#arHistorySelect option').count()==3
 page.select_option('#arHistorySelect','grok:rsame')
 assert 'grok example' in page.locator('#grokContent').inner_text()
 page.select_option('#arHistorySelect','rsame')
 assert page.locator('#arProvider').input_value()=='claude'
 assert 'claude example' in page.locator('#arContent').inner_text()
 assert page.locator('#grokContent').is_hidden()
 page.select_option('#arHistorySelect','grok:rsame')
 page.once('dialog',lambda d:d.accept())
 page.click('#arMore')
 page.click('#arHistoryDelete',timeout=3000)
 assert page.evaluate('removed')==[['grokResearchHistory','ABC','reports','rsame']]
 assert len(page.evaluate('probeCalls'))==1
 assert not errors,errors
 browser.close()
