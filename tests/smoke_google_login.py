"""Mock signed-out UI/navigation smoke; no credentials or external traffic.
Run with DP_TEST_BROWSER=chromium or webkit; CHROMIUM may point to Edge.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlsplit
import os

ROOT = Path(__file__).resolve().parents[1]
mock = """
const log=window.googleSmokeCalls=[];
class GoogleAuthProvider{setCustomParameters(v){log.push(['picker',v.prompt]);}}
const testAuth={currentUser:null,onAuthStateChanged(fn){setTimeout(()=>fn(null),80)},
  async setPersistence(v){log.push(['persistence',v]);},
  async signInWithPopup(provider){log.push(['popup',provider instanceof GoogleAuthProvider]);throw {code:'auth/popup-closed-by-user'};}};
function makeAuth(){return testAuth}
makeAuth.GoogleAuthProvider=GoogleAuthProvider;
makeAuth.Auth={Persistence:{LOCAL:'local',SESSION:'session'}};
window.firebase={initializeApp(){},auth:makeAuth,database:()=>({goOffline(){},goOnline(){}})};
"""
with sync_playwright() as pw:
    name=os.environ.get('DP_TEST_BROWSER','chromium')
    browser=getattr(pw,name).launch(**({'executable_path':os.environ['CHROMIUM']} if name=='chromium' and os.environ.get('CHROMIUM') else {}))
    page=browser.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
        u=urlsplit(r.request.url)
        if (u.hostname=='www.gstatic.com' and 'firebase' in u.path) or (u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/assets/vendor/firebase/')):
            r.fulfill(content_type='text/javascript',body=mock if 'firebase-app-' in u.path else '')
        elif u.hostname=='dewey999.github.io' and u.path.startswith('/dp-capital/'):
            source=(ROOT/(u.path[len('/dp-capital/'):] or 'index.html')).resolve()
            if ROOT in source.parents and source.is_file():
                r.fulfill(path=source)
            else:
                r.abort()
        else:
            r.abort()
    page.route('**/*',route)
    page.goto('https://dewey999.github.io/dp-capital/')
    google=page.locator('#googleLogin')
    page.wait_for_function("document.body.classList.contains('auth-resolved') && !document.getElementById('googleLogin').disabled")
    assert google.is_visible()
    assert page.locator('#authDivider').is_visible()
    page.locator('#authRegister').click()
    assert google.is_hidden()
    page.locator('#authRegister').click()
    assert google.is_visible()
    page.locator('#authReset').click()
    assert google.is_hidden()
    page.locator('#authRegister').click()
    assert google.is_visible()
    page.locator('#remember').uncheck()
    google.click()
    page.wait_for_function("document.getElementById('authMessage').textContent.includes('cancelled')")
    assert page.evaluate('window.googleSmokeCalls')==[['picker','select_account'],['persistence','session'],['popup',True]]
    assert google.is_enabled()
    assert page.locator('#authSubmit').is_enabled()
    page.reload()
    page.wait_for_function("document.body.classList.contains('auth-resolved') && !document.getElementById('googleLogin').disabled")
    assert google.is_visible()
    assert not errors,errors
    browser.close()
    print(name, 'mock login smoke passed')
