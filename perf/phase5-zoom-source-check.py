"""Read only the two frozen public chart assets, not any financial holdout."""
from pathlib import Path
import json,subprocess,hashlib
refs=['9e1e30430e9832a326c74c6ed5cbf5dec9fa9325','41f810a92c0994fb820035e1497206e066b90542']
src={r:subprocess.check_output(['git','show',r+':assets/js/price-chart.js'],text=True) for r in refs}
anchors={'viewportCache':('function shownData','function withDeveloping'),'selectedRows':('function all(){','let openingTimer;'),'paintDrawZoom':('function paint(){',"host.querySelectorAll('[data-pc-period]').forEach(b=>b.onclick="),'wheelAndKeyboard':("c.addEventListener('wheel'","if(typeof ResizeObserver")}
def h(s):return hashlib.sha256(s.encode()).hexdigest()
rows={}
for key,(start,end) in anchors.items():
 parts={r:t[t.index(start):t.index(end,t.index(start))] for r,t in src.items()}
 rows[key]={'bytes':len(next(iter(parts.values())).encode()),'same':len(set(parts.values()))==1,'sha256':{r:h(p) for r,p in parts.items()}}
assert all(v['same'] for v in rows.values())
print(json.dumps({'refs':refs,'identicalSections':rows,'note':'Chart source equality; not proof of equal browser work under other changed application state.'},indent=2))
