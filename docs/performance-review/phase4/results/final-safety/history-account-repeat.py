"""Repeat the exact prior account fixture on byte-pinned P3 and P4; no timing inference."""
import json, os, runpy, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]).resolve(); roots={'p3':Path(sys.argv[2]).resolve(),'p4':Path(sys.argv[3]).resolve()}
m=runpy.run_path(str(base/'perf/history-scope-browser.py'))
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM'], args=['--no-sandbox'])
 for i,arm in enumerate(['p3','p4','p4','p3','p3','p4']):
  page,errors=m['measure'](browser,roots[arm])
  try:
   result=page.evaluate(m['case'],'account'); result['errors']=errors.copy(); print(json.dumps({'order':i+1,'arm':arm,'result':result}),flush=True)
  except Exception as exc: print(json.dumps({'order':i+1,'arm':arm,'error':str(exc)}),flush=True)
  finally:page.close()
 browser.close()
