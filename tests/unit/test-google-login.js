'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const account=fs.readFileSync('assets/js/account-and-watchlist.js','utf8');
const journal=fs.readFileSync('assets/js/journal.js','utf8');
const modes=account.slice(account.indexOf('let authMode='),account.indexOf('function toast('));
const controls=journal.slice(journal.indexOf('function setAuthControls('),journal.indexOf('let revealPending ='));
const error=journal.slice(journal.indexOf('function authError('),journal.indexOf('async function submitAuth('));
const google=journal.slice(journal.indexOf('async function submitGoogleAuth('),journal.indexOf('document.getElementById("authForm").addEventListener("submit"'));
function fixture({remember=true, popup, persistence}={}){
 const nodes=new Map(),calls=[];
 function el(id){
   if(!nodes.has(id))nodes.set(id,{hidden:false,disabled:false,checked:remember,type:'password',textContent:'',handlers:{},
     addEventListener(type,f){this.handlers[type]=f;},setAttribute(){}});
   return nodes.get(id);
 }
 for(const id of ['authSubmit','authRegister','authReset','googleLogin'])el(id).disabled=true;
 class Provider{setCustomParameters(p){calls.push(['accountChoice',p]);}}
 const auth={currentUser:null,async setPersistence(p){calls.push(['persistence',p]);await persistence?.();},
   async signInWithPopup(p){calls.push(['popup',p instanceof Provider]);await popup?.(auth);}};
 const firebase={auth:{GoogleAuthProvider:Provider,Auth:{Persistence:{LOCAL:'local',SESSION:'session'}}}};
 const state=new Function('document','firebase','auth','eye',`
   const authSubmit=document.getElementById('authSubmit'),authRegister=document.getElementById('authRegister'),
    authReset=document.getElementById('authReset'),authPassword=document.getElementById('authPassword'),
    googleLogin=document.getElementById('googleLogin'),authMessage=document.getElementById('authMessage');
   let authBusy=false,activeUid=null;
   ${modes}\n${controls}\n${error}\n${google}
   return {setAuthMode,setAuthControls,submitGoogleAuth,setActiveUid(v){activeUid=v;},busy(){return authBusy;}};
 `)({getElementById:el},firebase,auth,()=> '');
 return {state,el,calls,auth};
}
test('initial sign-in button is visible but disabled until auth resolves; script cache versions match',()=>{
 const tag=html.match(/<button[^>]*id="googleLogin"[^>]*>/)[0];
 assert.match(tag,/\bdisabled\b/);assert.doesNotMatch(tag,/\bhidden\b/);
 assert.doesNotMatch(modes,/googleLogin['"]\)\.hidden\s*=\s*true/);
 for(const name of ['journal.js','account-and-watchlist.js']) {
   assert.equal(html.split(name+'?v=google-login-1').length-1,2);
 }
 const f=fixture();assert.equal(f.el('googleLogin').hidden,false);assert.equal(f.el('googleLogin').disabled,true);
 f.state.setAuthControls(true);assert.equal(f.el('googleLogin').disabled,false);
});
test('register/reset hide Google and divider; returning to sign-in restores both',()=>{
 const f=fixture();f.state.setAuthControls(true);
 for(const mode of ['register','reset','signin','register','signin']){
   f.state.setAuthMode(mode);
   assert.equal(f.el('googleLogin').hidden,mode!=='signin');
   assert.equal(f.el('authDivider').hidden,mode!=='signin');
   assert.equal(f.el('authPasswordField').hidden,mode==='reset');
   assert.equal(f.el('authExtra').hidden,mode!=='register');
   assert.equal(f.el('authOptions').hidden,mode!=='signin');
 }
});
test('Google uses Remember Me storage choice and account picker, not manual token storage',async()=>{
 for(const remember of [true,false]){
   const f=fixture({remember});f.state.setAuthControls(true);
   await f.el('googleLogin').handlers.click();
   assert.deepEqual(f.calls,[['accountChoice',{prompt:'select_account'}],['persistence',remember?'local':'session'],['popup',true]]);
 }
 assert.doesNotMatch(google,/localStorage|sessionStorage|linkWithCredential|dataRef|storagePath/);
});
test('initial disabled, non-login modes and authenticated accounts cannot start a popup',async()=>{
 const f=fixture();
 await f.state.submitGoogleAuth();assert.equal(f.calls.length,0);
 f.state.setAuthControls(true);
 for(const mode of ['register','reset']){f.state.setAuthMode(mode);await f.state.submitGoogleAuth();}
 f.state.setAuthMode('signin');f.state.setActiveUid('fake');await f.state.submitGoogleAuth();
 f.state.setActiveUid(null);f.auth.currentUser={uid:'fake'};await f.state.submitGoogleAuth();
 assert.equal(f.calls.length,0);
});
test('busy guard disables all auth actions and cancellation restores controls without leaking error details',async()=>{
 let reject;
 const f=fixture({popup:()=>new Promise((_,r)=>{reject=r;})});
 f.state.setAuthControls(true);const first=f.state.submitGoogleAuth();
 assert.equal(f.state.busy(),true);
 for(const id of ['authSubmit','authRegister','authReset','googleLogin'])assert.equal(f.el(id).disabled,true);
 await Promise.resolve();await f.state.submitGoogleAuth();
 assert.equal(f.calls.filter(c=>c[0]==='popup').length,1);
 reject({code:'auth/popup-closed-by-user',message:'private payload'});await first;
 assert.match(f.el('authMessage').textContent,/cancelled/);assert.doesNotMatch(f.el('authMessage').textContent,/private/);
 assert.equal(f.state.busy(),false);assert.equal(f.el('googleLogin').disabled,false);
});
test('successful Firebase session remains locked until the existing auth observer handles it',async()=>{
 const f=fixture({popup:auth=>{auth.currentUser={uid:'fake'};}});
 f.state.setAuthControls(true);await f.state.submitGoogleAuth();
 assert.equal(f.el('googleLogin').disabled,true);
 assert.equal(f.el('authSubmit').disabled,true);
 assert.equal(f.state.busy(),false);
});
test('persistence failure prevents popup and safely restores actions',async()=>{
 const f=fixture({persistence:()=>{throw {code:'auth/network-request-failed'};}});
 f.state.setAuthControls(true);await f.state.submitGoogleAuth();
 assert.equal(f.calls.filter(c=>c[0]==='popup').length,0);
 assert.match(f.el('authMessage').textContent,/Network error/);
 assert.equal(f.el('googleLogin').disabled,false);
});
