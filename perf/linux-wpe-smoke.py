"""Launch installed WPE executable explicitly on headless host without GTK4 (no native Safari claim)."""
import os,sys
from pathlib import Path
from playwright.sync_api import BrowserType
real=BrowserType.launch
def launch(self,**kw):
 if self.name=='webkit':kw.setdefault('executable_path',self.executable_path)
 return real(self,**kw)
BrowserType.launch=launch
root=Path(sys.argv[1]).resolve()
if sys.argv[2]=='dashboard':
  path=root/'perf/webkit-smoke.py'
elif sys.argv[2]=='login':
  os.environ['DP_TEST_BROWSER']='webkit';path=root/'tests/smoke_google_login.py'
else:raise ValueError('unknown smoke check')
exec(compile(path.read_text(),str(path),'exec'),{'__name__':'__main__','__file__':str(path)})
