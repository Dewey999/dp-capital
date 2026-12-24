"""Read-only public Pages probes. Use the exact checked-out revision served."""
from pathlib import Path
import sys, re, subprocess, gzip, json
root=Path(sys.argv[1]).resolve()
rc=Path(__file__).resolve().parent.parent
html=(root/'index.html').read_text()
base='https://dewey999.github.io/dp-capital/'
paths=['index.html','release.json','analysis-worker-refactor.js','assets/js/market-intelligence.js','assets/js/journal.js','assets/js/price-chart.js','assets/js/exchange-calendar.js']
for rootdir in [root,rc]:
    raw=[(rootdir/p).read_bytes() for p in paths]
    print('public baseline' if rootdir==root else 'candidate','changed assets bytes raw/gzip6',sum(map(len,raw)),sum(len(gzip.compress(v,compresslevel=6)) for v in raw))
for p in ['index.html','release.json','assets/js/market-intelligence.js','assets/sec/history/NBIS.json']:
    match=re.search(re.escape(p)+r'\?v=[^"]+',html)
    url=base+(match[0] if match else p)
    for i in range(3):
        data=subprocess.check_output(['curl','--compressed','-fsSL','--max-time','30','-w','\n%{time_starttransfer} %{time_total} %{size_download}',url])
        body,timing=data.rsplit(b'\n',1)
        if body!=(root/p).read_bytes():raise SystemExit('Serving revision differs for '+p)
        print(p,'ttfb_s total_s wire_body_bytes',timing.decode())
