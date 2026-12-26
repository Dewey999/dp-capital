"""Offline Fundamental Intelligence preview and behavior; synthetic data only, no provider traffic."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlsplit
import os
import json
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
        if ROOT in f.parents and f.is_file():
            if f.name=='market-intelligence.js':
                code=f.read_text()
                anchor='window.DPProTest={parseCSV,indicators:DPV9.indicators};})();'
                assert code.count(anchor)==1
                hook="""window.fiTestHealth=(variant)=>{
                  const accession='0000000001-26-000001',end='2026-09-30',filed='2026-11-01',proof=(tag)=>({accession,end,tag}),reported=(tag,value)=>({accession,end,tag,value,unit:'USD'});
                  const h={end,filed,cash:18,debt:variant==='already-covered'?7:null,provenance:{cash:proof('Cash'),equity:proof('Equity')}};
                  const e={end:variant==='mismatch'?'2026-06-30':end,filed,accession,currency:'USD',debt:9,reportedDebt:9,method:'sum_of_exact_reported_consolidated_balance_sheet_components',debtBasis:'Reported debt including finance leases',components:[{kind:'current',value:2},{kind:'noncurrent',value:variant==='bad-total'?8:7}],reportedCash:reported('Cash',18),reportedEquity:reported('Equity',90),
                   source:{instanceUrl:'https://www.sec.gov/Archives/edgar/data/1/000000000126000001/source.xml',labelsUrl:'https://www.sec.gov/Archives/edgar/data/1/000000000126000001/labels.xml'}};
                  return fiHealthOverlay(h,e);
                };
                window.fiTestValuation=(variant)=>{
                  const old=marketContext,oldScope=dpValScope,oldCache=dpValCache.get(earnStock.ticker),t=earnStock.ticker;
                  const stamp=Date.now()+(variant==='stale'?-8*86400000:variant==='future'?120000:0);
                  marketContext={...old,ticker:t,quote:{price:100,previousClose:99,asOf:new Date(stamp).toISOString()}};
                  dpValScope=JSON.stringify([activeUid,dpCredentialGeneration]);
                  dpValCache.set(t,{at:Date.now(),ttl:1800000,data:{ticker:variant==='mismatch'?'WRONG':t,source:'Finnhub',marketCapUsd:100e9,peTtm:20,peBasis:'peTTM',forwardEps:4}});
                  fiPaintOverview();
                  const values=[...document.querySelectorAll('#fiOverview .fi-kpi strong')].map(x=>x.textContent);
                  const price=document.getElementById('fiPrice').textContent;
                  marketContext=old;dpValScope=oldScope;if(oldCache)dpValCache.set(t,oldCache);else dpValCache.delete(t);
                  fiPaintOverview();return {values,price};
                };
                window.fiTestRows=()=>fiQuarterRows();
                window.fiVerifiedReplay=(sample)=>{
                  fiClear();earnFlight?.abort();earnFlight=null;fiEnabled=false;
                  earnStock={ticker:sample.ticker,company:(sample.company||sample.ticker)+' · offline SEC replay'};
                  earnData={};fiData={...sample,health:fiHealthOverlay(sample.health,sample.financialHealthEvidence)};fiDataKey=fiCurrent();fiParts={core:'ready',filings:'ready'};
                  fiStatus='OFFLINE SEC FILING REPLAY · no live quote, estimates or account data';
                  fiPeriod='quarterly';fiSeries='income';earnIdentity();earnRender();
                };"""
                r.fulfill(content_type='text/javascript',body=code.replace(anchor,hook+anchor))
            else:r.fulfill(path=f)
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
 page.evaluate("""()=>{window.fiRequests=0;window.fiFilingRequests=0;window.fiFail=false;window.fiFilingFail=false;window.fiFilingDelay=0;window.fiCalendarCalls=0;window.fiReactionCalls=0;window.fiTimingMissing=false;window.fiFilingMode='normal';window.fiQ4Mode=false;window.fiQ4Requests=[];window.fiIdentityFalse=false;
  const syntheticPeriodic={form:'10-Q',end:'2026-09-30',filed:'2026-11-01',accession:'0000000001-26-000001',url:'https://www.sec.gov/Archives/edgar/data/1/000000000126000001/fixture.htm'};
  const syntheticAnnual={form:'10-K',end:'2025-12-31',filed:'2026-02-01',accession:'0000000001-26-000002',url:'https://www.sec.gov/Archives/edgar/data/1/000000000126000002/fixture.htm'};
  const syntheticFilings=[syntheticPeriodic,syntheticAnnual].map(v=>({form:v.form,date:v.filed,reportDate:v.end,url:v.url}));
  const base=dpApi;
  dpApi=async(path,opts)=>{
   if(path==='sec-financials')return new Response(JSON.stringify({ticker:'TEST',quarterly:{revenue:[{end:'2026-09-30',value:40000000000}],netIncome:[{end:'2026-09-30',value:10000000000}]},filings:[]}));
   if(path==='sec-fundamental-filings'){
    fiFilingRequests++;
    if(fiFilingDelay)await new Promise(resolve=>setTimeout(resolve,fiFilingDelay));
    if(fiFilingFail)return new Response('{}',{status:429});
    const payload=JSON.parse(opts.body),ticker=payload.target;fiQ4Requests.push(payload.q4End||null);
    const q4=payload.q4End?{reportedQuarterlyEps:[{end:payload.q4End,value:9.87,method:'reported_earnings_exhibit',url:'https://www.sec.gov/Archives/edgar/data/1/000000000126000001/fixture.htm'}]}:{};
    const special=fiFilingMode==='normal'?{}:fiFilingMode==='negative'?{segments:[{name:'Reported segment A',value:32e9},{name:'Reported segment B',value:-8e9}],segmentPeriod:{end:'2026-09-30',chartType:'table',reportedSegmentTotal:24e9,consolidatedTotal:24e9}}:{segmentPeriod:{end:'2026-09-30',chartType:'donut',reportedSegmentTotal:40e9,consolidatedTotal:fiFilingMode==='bad'?44e9:41e9},segmentReconciliation:[{name:'Reported reconciliation',value:1e9}]};
    return new Response(JSON.stringify({ticker,source:'SEC EDGAR',identityVerified:true,partial:false,segments:[{name:'Reported segment A (fixture)',value:32e9},{name:'Reported segment B (fixture)',value:8e9}],segmentPeriod:'Synthetic quarter',...special,...q4,ownership:{institutionalPct:null,insiderPct:null,beneficialHolders:[{name:'Synthetic reporting person',securityClass:'Class A',percentOfClass:4.8,shares:100,date:'2026-11-10',filed:'2026-11-12',amendment:true,url:'https://www.sec.gov/Archives/edgar/data/1/000000000126000001/fixture.xml'}]},insiders:[{name:'Synthetic insider',description:'Open-market or private sale',code:'S',date:'2026-09-15',filed:'2026-09-17',shares:100,value:10000}],filings:syntheticFilings,earningsEvents:[{date:'2026-11-12',form:'8-K',url:'https://www.sec.gov/Archives/edgar/data/1/000000000126000001/fixture.htm',timingVerified:false,evidence:'Synthetic fixture: results issued on November 12, 2026.'}]}));
   }
   if(path==='sec-fundamentals'){
    fiRequests++;
    if(fiFail)return new Response('{}',{status:429});
    const ticker=JSON.parse(opts.body).target;
    if(fiIdentityFalse)return new Response(JSON.stringify({ticker,source:'SEC EDGAR',identityVerified:false,quarterly:[],annual:[],ttm:{},health:{},limitations:['Issuer mismatch; withhold predecessor.']}));
    const quarterly=Array.from({length:8},(_,i)=>({end:new Date(Date.UTC(2024,11+3*i,31)).toISOString().slice(0,10),revenue:(20+i*6)*1e9,netIncome:(5+i*2)*1e9,dilutedEps:fiQ4Mode&&i===4?null:.5+i*.2,fcf:(3+i*1.4)*1e9,yoy:{revenue:12.5},yoyComparisons:{netIncome:{status:"nonpositive_prior",prior:-1e9,changeAbsolute:(6+i*2)*1e9,percent:null}}}));
    return new Response(JSON.stringify({ticker,source:'SEC EDGAR',identityVerified:true,partial:false,statementFreshness:{latestPeriodicFiling:syntheticPeriodic,latestAnnualFiling:syntheticAnnual},asOf:'SYNTHETIC FIXTURE — NOT MARKET DATA',profile:{sector:'Test technology'},quarterly,annual:[{end:'2025-12-31',revenue:100e9,netIncome:35e9,dilutedEps:4.2,fcf:25e9}],ttm:{end:'2026-09-30',revenue:160e9,netIncome:48e9,fcf:36e9,grossMargin:70,operatingMargin:-3.2,netMargin:30,fcfMargin:22.5},health:{end:'2026-09-30',cash:40e9,debt:11e9,netCash:29e9,currentRatio:2.4,debtEquity:0.2},filings:[]}));
   }return base(path,opts);
  };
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
   if(name==='finn-calendar'){fiCalendarCalls++;return {events:fiTimingMissing?[]:[{ticker:'TEST',date:'2026-11-12',actual:2.1,hour:'amc'}]};}
   if(name==='earnings-reaction'){fiReactionCalls++;return {source:'Synthetic Alpaca fixture',returns:{1:.025,3:-.01,5:.03}};}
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
 # Explicit opening starts the SEC request. Stock selection alone stays idle.
 assert page.evaluate('fiRequests===0&&fiFilingRequests===0')
 page.evaluate('fiFilingDelay=500')
 if page.locator('#earnPanel').is_visible():
    page.locator('#fiLoad').click()
 else:
    page.locator('#earnOpen').click()
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('SEC statements: loaded')&&document.querySelector('#fiLoadStatus').textContent.includes('Filing details: loading')")
 assert page.locator('#fiOverview .fi-kpi').count()==6
 page.evaluate("window.fiCoreChart=document.querySelector('#fiChart svg')")
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('Filing details: loaded')")
 assert page.evaluate("window.fiCoreChart===document.querySelector('#fiChart svg')"),'Unchanged financial chart must not be rebuilt when filing details arrive'
 assert page.evaluate('fiFilingRequests')==1
 assert page.evaluate('fiRequests')==1
 assert page.locator('#fiOverview .fi-kpi').count()==6
 assert page.locator('#fiChart svg g[tabindex]').count()==8
 assert page.locator('#fiMargins .negative').count()==1
 for disclosure in ('fiStatementsDisclosure','fiHistoryDisclosure','fiSourcesDisclosure'):
    page.locator('#'+disclosure+' > summary').click()
 page.wait_for_function("document.querySelector('#fiStatementsDisclosure').dataset.fiPending==='false'")
 assert page.locator('#fiSegments svg circle').count()==2
 valid=page.evaluate("window.fiTestValuation('fresh')")
 assert valid['values'][1]=='20.00×' and valid['values'][2]=='25.00×'
 assert page.evaluate("window.fiTestValuation('stale')")['values'][2]=='N/A'
 assert page.evaluate("window.fiTestValuation('future')")['price']=='N/A'
 assert page.evaluate("window.fiTestValuation('mismatch')")['values'][:3]==['N/A','N/A','N/A']
 h=page.evaluate("window.fiTestHealth('valid')")
 assert h['debt']==9 and h['netCash']==9 and abs(h['debtEquity']-0.1)<1e-12
 assert page.evaluate("window.fiTestHealth('mismatch')")['debt'] is None
 assert page.evaluate("window.fiTestHealth('bad-total')")['debt'] is None
 assert page.evaluate("window.fiTestHealth('already-covered')")['debt']==7
 assert page.evaluate('fiCalendarCalls===0&&fiReactionCalls===0')
 page.locator('#fiReactionRun').click()
 page.wait_for_function("document.querySelector('#fiReactionStatus').textContent.includes('not issuer-verified')")
 assert page.locator('#fiReactions').inner_text().find('2.5%')>=0
 assert page.evaluate('fiCalendarCalls===1&&fiReactionCalls===1')
 page.evaluate('fiTimingMissing=true')
 page.locator('#fiReactionRun').click()
 page.wait_for_function("document.querySelector('#fiReactionStatus').textContent.includes('No matching')")
 assert page.evaluate('fiCalendarCalls===2&&fiReactionCalls===1')
 page.evaluate('fiTimingMissing=false')
 page.locator('[data-fi-period=annual]').click()
 assert page.locator('#fiChart svg g[tabindex]').count()==1
 page.locator('[data-fi-period=quarterly]').click()
 page.locator('[data-fi-series=dilutedEps]').click()
 assert 'EPS' in page.locator('#fiChart svg').get_attribute('aria-label')
 page.locator('[data-fi-series=revenue]').click()
 assert page.locator("#fiChartDetail").is_hidden()
 page.locator(".fi-metrics > .fi-notes > summary").click()
 assert page.locator("#fiChartDetail").is_visible()
 page.locator("#fiStatusNotes summary").click()
 assert 'reported YoY' in page.locator('#fiChartDetail').inner_text()
 page.locator('[data-fi-series=netIncome]').click()
 page.locator('#fiChart svg g[tabindex]').last.focus()
 assert 'prior ≤0; percentage N/A' in page.locator('#fiChartDetail').inner_text()
 page.locator('#earnClose').click()
 page.locator('#earnOpen').click()
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('cached')")
 assert page.evaluate('fiRequests===1&&fiFilingRequests===1')
 preview=os.environ.get('FI_PREVIEW_DIR')
 for width,height,device_label in [(1440,900,'desktop'),(390,844,'mobile')]:
  page.set_viewport_size({'width':width,'height':height})
  for mode in ['light','dark']:
   page.evaluate(f"applyMode('{mode}')")
   page.locator('#earnBody').evaluate('(e)=>e.scrollTop=0')
   page.wait_for_timeout(120)
   assert page.locator('#earnPanel').is_visible()
   box=page.locator('#earnPanel').bounding_box()
   assert box['x']>=0 and box['x']+box['width']<=width+.1,(mode,box)
   assert page.locator('#earnBody').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),mode
   assert page.locator('#earnBody').evaluate('(e)=>e.scrollHeight>e.clientHeight')
   if preview:
    # Expand the scroll area for a full design review without changing runtime files.
    page.set_viewport_size({'width':width,'height':2800})
    review=page.add_style_tag(content="#proApp #earnPanel{position:absolute!important;left:8px!important;right:auto!important;top:8px!important;bottom:auto!important;max-height:none!important;width:"+("calc(100vw - 16px)" if device_label=="mobile" else "710px")+"!important} #earnBody{overflow:visible!important;max-height:none!important}")
    page.evaluate('scrollTo(0,0); document.activeElement?.blur()')
    page.mouse.move(1,1)
    page.wait_for_timeout(160)
    page.locator('#earnPanel').screenshot(path=f'{preview}/Fundamental-{device_label}-{mode}.png')
    review.evaluate('(e)=>e.remove()')
    page.set_viewport_size({'width':width,'height':height})
    page.evaluate('scrollTo(0,0)')
 page.evaluate("dpCredentialGeneration++;fiFail=true;fiFilingDelay=0")
 page.locator('#fiLoad').click()
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('unavailable')")
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert page.evaluate('fiRequests===2&&fiFilingRequests===2'),'Failure performs no automatic retry'
 assert page.locator('#fiSegments svg circle').count()==2,'Core failure must not block filings'
 page.evaluate("fiFail=false")
 page.locator('#fiLoad').click()
 page.wait_for_function("document.querySelector('#fiLoadStatus').textContent.includes('SYNTHETIC FIXTURE')")
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert page.evaluate('fiRequests===3&&fiFilingRequests===3'),'Core recovery must revalidate unpaired filing response'
 page.evaluate('dpCredentialGeneration++;fiFilingFail=true')
 page.locator('#fiLoad').click()
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert page.evaluate('fiRequests===4&&fiFilingRequests===4')
 assert page.locator('#fiChart svg g[tabindex]').count()==8,'Filing failure must not block core'
 page.evaluate('fiFilingFail=false')
 page.locator('#fiLoad').click()
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert page.evaluate('fiRequests===4&&fiFilingRequests===5'),'Retry only failed filings'
 assert page.locator('#fiSegments svg circle').count()==2
 for mode in ['reconciled','negative','bad']:
  page.evaluate('mode=>{dpCredentialGeneration++;fiFilingMode=mode}',mode)
  page.locator('#fiLoad').click()
  page.wait_for_function("!document.querySelector('#fiLoad').disabled")
  if mode=='reconciled':
   assert page.locator('#fiSegments svg circle').count()==2
   assert 'Consolidated total' in page.locator('#fiSegments').inner_text()
   assert '$41B' in page.locator('#fiSegments').inner_text()
  elif mode=='negative':
   assert page.locator('#fiSegments svg circle').count()==0
   assert '-$8B' in page.locator('#fiSegments').inner_text()
   assert 'percentages withheld' in page.locator('#fiSegmentDetail').inner_text()
  else:
   assert page.locator('#fiSegments svg circle').count()==0
   assert 'not reconciled' in page.locator('#fiSegments').inner_text()
  assert '4.8% of class' in page.locator('#fiBeneficial').inner_text()
  assert 'Synthetic reporting person' in page.locator('#fiBeneficial').inner_text()
 assert page.evaluate('fiQ4Requests.every(x=>x===null)'),'No EPS recovery request if direct EPS exists'
 page.evaluate("dpCredentialGeneration++;fiQ4Mode=true;fiFilingMode='normal'")
 page.locator('#fiLoad').click()
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert page.evaluate("fiQ4Requests.at(-1)==='2025-12-31'"),'Only request exact missing latest fiscal Q4'
 page.locator('[data-fi-series=dilutedEps]').click()
 bar=page.locator('#fiChart svg g[tabindex]').filter(has_text='25-12')
 assert bar.get_attribute('aria-label').find('$9.87')>=0
 bar.focus()
 assert 'reported earnings exhibit' in page.locator('#fiChartDetail').inner_text()
 assert page.locator('#fiChartSources a').count()==1
 page.locator('[data-fi-series=netIncome]').click()
 assert page.locator('#fiChart svg g[tabindex]').count()==8
 prior_filing_calls=page.evaluate('fiFilingRequests')
 page.evaluate("dpCredentialGeneration++;fiIdentityFalse=true;fiQ4Mode=false")
 page.locator('#fiLoad').click()
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert 'identity mismatch' in page.locator('#fiLoadStatus').inner_text()
 assert page.locator('#fiChart svg g[tabindex]').count()==0,'No legacy SEC fallback on explicit issuer mismatch'
 assert page.evaluate('fiFilingRequests')==prior_filing_calls,'No further filing request on mismatch'
 page.evaluate('fiIdentityFalse=false')
 page.locator('#fiLoad').click()
 page.wait_for_function("!document.querySelector('#fiLoad').disabled")
 assert page.locator('#fiChart svg g[tabindex]').count()==8
 assert not errors,errors
 # Optional actual SEC filing replay for owner review, never served as production data.
 verified=os.environ.get('FI_OFFICIAL_REPLAY')
 if preview and verified:
  target=Path(verified)
  paths=sorted(target.glob('*-actual-replay.json')) if target.is_dir() else [target]
  assert paths,'No actual replay files'
  for path in paths:
   sample=json.loads(path.read_text())
   assert sample.get('fixtureOnly') is True and sample.get('ticker') in ('NVDA','SPCX','TSLA','GOOGL','SOFI','JPM','XOM','WMT','COST','MSFT','UNH','JNJ','RDDT','AAPL','AMZN','META','BRK-B','BAC','PFE','V','KO','CAT','NEE','PLD','TSM','SHOP','RIVN','SBUX')
   page.evaluate('(sample)=>window.fiVerifiedReplay(sample)',sample)
   assert 'OFFLINE SEC FILING REPLAY' in page.locator('#fiLoadStatus').inner_text()
   assert page.locator('#fiPrice').inner_text()=='N/A'
   if sample.get('ticker') in ('NEE','PLD'):
    assert 'latest filed period 2026-09-30' in page.locator('#fiFreshness').inner_text()
    assert '2026-03-31' in page.locator('#fiTtmPeriod').inner_text()
    assert page.locator('#fiFreshnessSources a').count()==1
    assert page.locator('#fiLatestStatement').is_visible()
    latest=page.locator('#fiLatestStatement').inner_text()
    assert '2026-09-30' in latest and 'not merged' in latest
   else:
    assert not page.locator('#fiLatestStatement').is_visible()
   if sample.get('ticker')=='SBUX':
    q=next(r for r in page.evaluate('window.fiTestRows()') if r['end']=='2026-09-27')
    assert q['revenue']==9141200000 and q['netIncome']==677200000
    assert q['provenance']['revenue']['originalCalculated']==9141300000
    assert q['provenance']['netIncome']['originalCalculated']==677100000
    assert q['yoy'].get('revenue') is None and q['yoy'].get('netIncome') is None
   if sample.get('ticker')=='NVDA':
    q=next(r for r in page.evaluate('window.fiTestRows()') if r['end']=='2026-01-25')
    assert q['revenue']==68127000000 and q['netIncome']==42960000000
    assert q['provenance']['revenue']['method']=='reported_earnings_exhibit'
   if sample.get('ticker') in ('META','MSFT','PFE') and sample.get('reportedQuarterlyEps'):
    e=sample['reportedQuarterlyEps'][0]
    expected={'META':8.88,'MSFT':4.81,'PFE':-.29}[sample['ticker']]
    assert e['value']==expected
    q=next(r for r in page.evaluate('window.fiTestRows()') if r['end']==e['end'])
    assert q['dilutedEps']==expected and q['provenance']['dilutedEps']['method']=='reported_earnings_exhibit'
    assert q['provenance']['dilutedEps']['facts'][0]['url']==e['url']
    if e['method']=='reported_earnings_exhibit_common_basis':
     assert 'selected security class not independently established' in q['provenance']['dilutedEps']['displayScope']
   if sample.get('ticker')=='JNJ' and sample.get('recognizedBorrowingEvidence'):
    health=page.locator('#fiHealth').inner_text()
    assert all(v in health for v in ('Reported debt (carrying amount)','$44.65B','-$27.74B','0.55×'))
    assert 'Other obligations are excluded' in page.locator('#fiDebtBasis').inner_text()
    assert page.locator('#fiHealthSources a').count()>0
   if sample.get('ticker') in ('NEE','PLD') and sample.get('periodDebtEvidence'):
    text=page.locator('#fiLatestHealth').inner_text()
    exp={'NEE':('$113.93B','-$108.35B','1.85×'),'PLD':('$36.83B','-$34.56B','0.66×')}[sample['ticker']]
    assert all(v in text for v in exp),text
    assert 'other obligations are excluded' in text and 'not merged' in text
   if sample.get('ticker') in ('META','PFE') and sample.get('reportedRevenueLessCostEvidence'):
    text=page.locator('#fiMargins').inner_text()
    exp={'META':('$195.78B','81.0%'),'PFE':('$46.68B','73.4%')}[sample['ticker']]
    assert all(v in text for v in exp) and 'Not reported gross profit or gross margin' in text,text
    assert sample['ttm']['grossMargin'] is None
   if sample.get('ticker')=='BRK-B' and sample.get('cashReconciliationEvidence'):
    text=page.locator('#fiHealth').inner_text()
    assert 'Cash excl. restricted (reconciled)' in text and '$40.7B' in text,text
    assert sample['health']['cash'] is None
   if sample.get('ticker') in ('AMZN','RIVN') and sample.get('longTermCarryingEvidence'):
    text=page.locator('#fiHealth').inner_text()
    expected={'AMZN':'$179.95B','RIVN':'$4.45B'}[sample['ticker']]
    assert expected in text and 'Not total debt' in page.locator('#fiDebtBasis').inner_text(),text
    assert sample['health']['debt'] is None
   if sample.get('ticker')=='META' and sample.get('reportedQuarterlyIssuerFcf'):
    text=page.locator('#earnSourceRows').text_content()
    assert all(v in text for v in ('$14.077B','$14.831B','$13.152B','$13.563B','$43.585B','$46.109B','$52.103B','$54.072B','Kept separate from valuation and TTM')),text
   if sample.get('ticker')=='BRK-B':
    assert 'Other registered title' in page.locator('#fiBeneficial').inner_text()
   if sample.get('ticker')=='V':
    assert next(r for r in page.evaluate('window.fiTestRows()') if r['end']=='2026-09-30')['dilutedEps'] is None
   if sample.get('ticker')=='V' and sample.get('selectedClassAnnualEps'):
    text=page.locator('#earnSourceRows').text_content()
    assert all(v in text for v in ('$3.19','$2.62','$12.32','$10.20','Selected share class only')),text
   if sample.get('ticker')=='TSM':
    assert 'IFRS' in page.locator('#fiSector').inner_text()
    assert page.locator('#fiChart svg g[tabindex]').count()==0
    assert '20-F' in page.locator('#fiFilings').inner_text() and '6-K' in page.locator('#fiFilings').inner_text()
   segments=sample.get('segments',[])
   if segments:
    assert page.locator('#fiSegments .fi-segment-list').count()==1
    assert page.locator('#fiSegments svg circle').count()==(0 if sample.get('segmentPeriod',{}).get('chartType')=='table' else len(segments))
   else:
    assert page.locator('#fiSegments svg circle').count()==0
    assert 'N/A' in page.locator('#fiSegments').inner_text() or 'one reportable segment' in page.locator('#fiSegments').inner_text()
   if sample['ticker']=='TSLA':
    assert page.locator('#fiConsensusSource a').get_attribute('href')=='https://ir.tesla.com/'
    assert 'noopener' in page.locator('#fiConsensusSource a').get_attribute('rel')
   if sample.get('segmentReconciliation'):
    assert page.locator('.fi-segment-reconciliation').count()==1
   if sample.get('ownership',{}).get('beneficialHolders'):
    assert 'of class' in page.locator('#fiBeneficial').inner_text()
   for width,height,device_label in [(1440,900,'desktop'),(390,844,'mobile')]:
    page.set_viewport_size({'width':width,'height':height})
    for mode in ['light','dark']:
     page.evaluate(f"applyMode('{mode}')")
     page.locator('#earnBody').evaluate('(e)=>e.scrollTop=0')
     assert page.locator('#earnBody').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),(sample['ticker'],mode)
     page.set_viewport_size({'width':width,'height':3900})
     review=page.add_style_tag(content="#proApp #earnPanel{position:absolute!important;left:8px!important;right:auto!important;top:8px!important;bottom:auto!important;max-height:none!important;width:"+("calc(100vw - 16px)" if device_label=="mobile" else "710px")+"!important} #earnBody{overflow:visible!important;max-height:none!important}")
     page.evaluate('scrollTo(0,0); document.activeElement?.blur()')
     page.mouse.move(1,1)
     page.wait_for_timeout(160)
     if mode=='dark' or sample['ticker'] in ('NVDA','TSLA','JPM','MSFT','WMT','AAPL','NEE','PLD','SBUX','TSM','BAC','BRK-B'):
      page.locator('#earnPanel').screenshot(path=f'{preview}/{sample["ticker"]}-offline-{device_label}-{mode}.png')
     if sample["ticker"]=='SBUX' and mode=='dark' and device_label=='desktop':
      page.locator('#fiChart svg g[tabindex]').last.focus()
      assert '9,141,200,000' in page.locator('#fiChartDetail').inner_text()
      assert 'original derived' in page.locator('#fiChartDetail').inner_text()
      assert 'filed 2026-10-29' in page.locator('#fiChartDetail').inner_text()
      page.locator('#earnPanel').screenshot(path=f'{preview}/SBUX-Q4-source-detail-desktop-dark.png')
      page.evaluate('document.activeElement?.blur()')
     review.evaluate('(e)=>e.remove()')
     page.set_viewport_size({'width':width,'height':height})
   print(sample['ticker']+' actual SEC offline popup verified in light/dark desktop/mobile')
 print('Fundamental popup: startup zero new calls, explicit request/cache, quarterly/annual/EPS, negative margins, segments, theme, mobile scroll and no overflow passed. Synthetic fixtures only.')
 browser.close()
