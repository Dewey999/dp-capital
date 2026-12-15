"""Owner visibility, authenticated refresh, stale clearing; mock only."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import os, re
ROOT=Path(__file__).resolve().parents[1]
source=(ROOT/'assets/js/journal.js').read_text()
m=re.search(r'const\s+ownerUid\s*=\s*["\']([^"\']+)["\']',source)
assert m, 'Existing owner UID declaration not found'
import json
owner=m.group(1)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 for is_owner in (False,True):
  page=browser.new_page(viewport={'width':390,'height':844})
  errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  mock="""
const testUser={uid:UID,email:'demo@example.test',getIdToken:async()=>'mock-token'};
const testAuth={currentUser:testUser,onAuthStateChanged(fn){setTimeout(()=>fn(testUser),80)}};
const testRef={on(k,fn){setTimeout(()=>fn({val:()=>null}),20)},child(){return this},off(){},set(){return Promise.resolve()}};
window.firebase={initializeApp(){},auth:()=>testAuth,database:()=>({ref(){return testRef},goOffline(){},goOnline(){}})};
""".replace('UID',json.dumps(owner if is_owner else 'mock-nonowner'))
  def route(r):
   u=urlsplit(r.request.url)
   if u.hostname=='www.gstatic.com' and 'firebase' in u.path:
    r.fulfill(content_type='text/javascript',body=mock if 'firebase-app-' in u.path else '')
   elif u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/'):
    f=(ROOT/(u.path[len('/dp-capital/'):] or 'index.html')).resolve()
    if ROOT in f.parents and f.is_file():r.fulfill(path=f)
    else:r.abort()
   elif u.hostname=='dp-observation-status-565288743974.us-central1.run.app':
    requests.append(r.request.method)
    headers={'Access-Control-Allow-Origin':'https://dewey999.github.io','Access-Control-Allow-Headers':'Authorization','Access-Control-Allow-Methods':'GET, OPTIONS'}
    if r.request.method=='OPTIONS':r.fulfill(status=204,headers=headers)
    else:
     assert r.request.all_headers().get('authorization')=='Bearer mock-token'
     r.fulfill(json={'schema':1,'engineCommit':'a1bff77417fc6c7ad23a7ab7c5f2a877cd402891','universe':127,'archivedSessions':0,'latest':None,'checkedAt':'2026-12-15T14:10:00Z'},headers=headers)
   else:r.abort()
  page.route('**/*',route)
  page.goto('https://dewey999.github.io/dp-capital/')
  page.locator('body.dashboard-ready').wait_for()
  page.wait_for_timeout(300)
  assert not errors,errors
  assert not requests
  assert page.locator('#dpObservationPanel').count()==0
  assert page.locator('#dpObservationOpen').evaluate('(e)=>e.hidden') == (not is_owner)
  if is_owner:
   page.locator('#dpObservationOpen').evaluate('(e)=>{e.closest("details").open=true;e.click()}')
   page.locator('#dpObservationPanel').wait_for(state='visible')
   page.wait_for_function('document.querySelector("#dpObservationPanel [data-field=sessions]").textContent==="0"')
   assert 'GET' in requests
   assert page.locator('#dpObservationPanel [data-status]').text_content()=='No observations archived yet'
   page.locator('#dpObservationPanel [data-close]').click()
   page.wait_for_function('document.querySelector("#dpObservationPanel [data-field=sessions]").textContent==="—"')
  assert not errors,errors
  page.close()
 browser.close()
print('Owner observation panel mock browser smoke passed')
