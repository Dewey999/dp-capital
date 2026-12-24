"""Original independent two-tab fixture, with reviewed Phase3 transport. OS namespace never obtains an external route even during synthetic reconnect toggle."""
from pathlib import Path
import os,sys
root=Path(sys.argv[1]).resolve();f=Path(os.environ.get('DP_FI_FIXTURE_ROOT',str(root))).resolve()/'perf/phase3-market-replay.py'
s=f.read_text().split('def metrics(s):')[0]
needle="page=browser.new_page(viewport={'width':1540,'height':950},device_scale_factor=float(os.getenv('DPR','1')),service_workers='block')"
assert s.count(needle)==1;s=s.replace(needle,'page=browser.new_page()')
# Same reviewed fixture setup with lexical context expected by measure.
ns={'__file__':str(f),'__name__':'__main__'};exec(compile(s,str(f),'exec'),ns)
f2=Path(os.environ['DP_FI_FIXTURE_ROOT'])/'perf/multitab.py';q=f2.read_text().split('\nwith sync_playwright() as pw:')[1];q='with sync_playwright() as pw:'+q
q=q.replace("args=['--no-sandbox']","args=['--no-sandbox','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']")
q=q.replace('context=browser.new_context()','context=browser.new_context(offline=True,service_workers=\'block\')')
exec(compile(q,str(f2),'exec'),ns)
