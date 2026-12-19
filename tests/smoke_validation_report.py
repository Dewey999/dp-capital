"""Isolated Chromium panel test using synthetic aggregates; no live provider calls."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
script=(ROOT/'assets/js/observation-panel.js').read_text()
b=dict(opportunities=127,unavailable=126,pending=0,unverified=0,sealed=0,evaluated=1,contact=1,gapThrough=0,held=1,reaction=1,reactionKnown=1,otm=1,atm=0,touched=0,meanDistance=.05)
report=dict(schema=1,protocol='v1-2026-pilot',cutoff='2026-12-31',asOf='2026-12-18T22:00:00Z',sessions=1,evaluatedSessions=1,zones={f'{t}/{s}':b for t in ['Immediate','Intermediate','Intermediate 2','Major structural'] for s in ['support','resistance']},strikes={f'{d}/{s}/{i}':b for d in [1,4,7,14,30] for s in ['put','call'] for i in range(3)})
status=dict(schema=1,engineCommit='a1bff77417fc6c7ad23a7ab7c5f2a877cd402891',universe=127,archivedSessions=1,latest=dict(session='2026-12-15',counts=dict(captured=127),unavailable=[]),checkedAt='2026-12-18T22:00:00Z',report=report,scoring='verified-pilot-report')
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 for owner in [True,False]:
  page=browser.new_page(viewport={'width':390,'height':844})
  page.set_content('<details open><button id="signOutBtn">Sign out</button></details>')
  page.evaluate("""(owner)=>{window.ownerUid='owner';window.activeUid=owner?'owner':'other';window.authorized=true;const user={uid:activeUid,getIdToken:async()=>'fixture'};window.auth={currentUser:user,onAuthStateChanged(fn){fn(user)}};}""",owner)
  page.evaluate("(status)=>{window.fetch=async()=>({ok:true,json:async()=>status});}",status)
  page.add_script_tag(content=script)
  assert page.locator('#dpObservationOpen').is_visible()==owner
  if owner:
   page.locator('#dpObservationOpen').click()
   page.wait_for_function("document.querySelector('[data-status]').textContent.includes('pilot outcomes')")
   assert '100.0% (1/1)' in page.locator('[data-metric="Immediate/support"]').inner_text()
   assert 'S1: 100.0% (1/1)' in page.locator('[data-strike="4/put"]').inner_text()
   assert 'mean distance 5.00%' in page.locator('[data-strike="4/put"]').get_attribute('title')
   page.locator('[data-close]').click()
   page.wait_for_function("document.querySelector('[data-strike]').textContent==='—'")
  else: assert page.locator('#dpObservationPanel').count()==0
  page.close()
 browser.close()
print('Isolated validation report panel smoke passed')
