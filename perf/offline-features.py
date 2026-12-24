"""Run only selected NON-AUTH feature tests, in network-empty namespace. All SDK responses are local stubs."""
import os,sys,re
from pathlib import Path
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1' and Path('/proc/net/route').is_file()
assert not any(len(s.split())>1 and s.split()[1]=='00000000' for s in Path('/proc/net/route').read_text().splitlines())
if Path('/proc/net/dev_snmp6').is_dir():assert set(os.listdir('/proc/net/dev_snmp6'))<={'lo'}
from playwright.sync_api import Route,Browser,BrowserType
orig=Route.fulfill; page=Browser.new_page; context=Browser.new_context; launch=BrowserType.launch
def fulfill(self,*args,**kw):
 p=kw.get('path')
 if p and Path(p).name=='index.html':
  body=''.join(l for l in Path(p).read_text().splitlines(keepends=True) if 'rel="preconnect"' not in l and 'rel="dns-prefetch"' not in l)
  kw.pop('path'); kw.update(body=body,content_type='text/html')
 return orig(self,*args,**kw)
def offline_page(self,**kw):
 kw.update(offline=True,service_workers='block');return page(self,**kw)
def offline_ctx(self,**kw):
 kw.update(offline=True,service_workers='block');return context(self,**kw)
def local_chrome(self,**kw):
 assert self.name=='chromium'
 kw['args']=[*kw.get('args',[]),'--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND'];return launch(self,**kw)
Route.fulfill=fulfill;Browser.new_page=offline_page;Browser.new_context=offline_ctx;BrowserType.launch=local_chrome
root=Path(sys.argv[1]).resolve();name=sys.argv[2]
assert name in ['smoke_fundamental','smoke_journal_notes','smoke_market_calendar','smoke_observation_panel','smoke_sec_history']
source=root/'tests'/(name+'.py');exec(compile(source.read_text(),str(source),'exec'),{'__name__':'__main__','__file__':str(source)})
