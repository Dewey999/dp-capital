from pathlib import Path
import sys,os,runpy
assert os.environ.get('DP_DISCONNECTED_FIXTURE')=='1'
assert {x.split(':')[0].strip() for x in Path('/proc/net/dev').read_text().splitlines()[2:] if ':' in x}<= {'lo'}
assert not any(len(l.split())>1 and l.split()[1]=='00000000' for l in Path('/proc/net/route').read_text().splitlines())
assert not Path('/proc/net/dev_snmp6').is_dir() or set(os.listdir('/proc/net/dev_snmp6'))<= {'lo'}
root=Path(sys.argv[1]).resolve()
script=root/'perf/history-scope-browser.py'
sys.argv=[str(script),str(root),'--assert']
runpy.run_path(str(script),run_name='__main__')
