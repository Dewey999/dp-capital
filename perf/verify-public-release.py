"""Read-only smoke test of DP Capital's public release, no dashboard login.
Call with the exact checkout expected to be serving. Private/provider traffic is not tested.
"""
from pathlib import Path
import hashlib, json, re, sys, urllib.parse, urllib.request

ROOT=Path(sys.argv[1]).resolve()
BASE='https://dewey999.github.io/dp-capital/'
manifest=json.loads((ROOT/'release.json').read_text())
html=(ROOT/'index.html').read_text()
market=(ROOT/'assets/js/market-intelligence.js').read_text()
assert f'<meta name="dp-build" content="{manifest["version"]}">' in html
paths=['release.json','index.html','assets/js/journal.js','assets/js/market-intelligence.js','assets/js/price-chart.js','assets/js/exchange-calendar.js','assets/js/software-update.js','assets/js/account-and-watchlist.js','client-services.js','v9-engine-refactor.js','analysis-worker-refactor.js']
# Build URLs exactly as used by clients whenever a cache version is declared.
for path in paths:
    match=re.search(re.escape(path)+r'\?v=[A-Za-z0-9._-]+',html+'\n'+market)
    url=BASE+(match.group(0) if match else path)
    with urllib.request.urlopen(url,timeout=25) as reply:
        assert reply.status==200 and reply.geturl().startswith(BASE),'unexpected redirect/status'
        body=reply.read()
    expected=(ROOT/path).read_bytes()
    assert body==expected, f'Public bytes differ: {path}'
    print(hashlib.sha256(body).hexdigest(),len(body),path,flush=True)
print('Verified public build:',manifest['version'])
print('No account login, private provider request or browser latency claim.')
