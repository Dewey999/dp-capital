"""Build a dated public-only SEC display cache from validated replay outputs."""
from pathlib import Path
import json, hashlib, base64

root = Path(__file__).resolve().parents[1]
dest = root / 'assets/sec/history'
dest.mkdir(exist_ok=True)
keys = ('ticker','source','asOf','partial','identityVerified','statementFreshness',
        'profile','quarterly','annual','ttm','health','limitations')
for ticker, item in sorted(json.loads(Path('receipts.json').read_bytes()).items()):
    core = item['core']
    if core['partial'] or core['identityVerified'] is not True or ticker != core['ticker']:
        raise ValueError(ticker)
    data = {k:core[k] for k in keys if k in core}
    if ticker in ('ANT','SPCX'):
        ipo=json.loads((dest.parent/(ticker+'.json')).read_bytes())
        assert ipo['ticker']==ticker and ipo['freshness']==core.get('statementFreshness')
        data['reviewHistory']={k:ipo[k] for k in ('quarterly','annual')}
    assert core['source']=='SEC EDGAR' and (data['quarterly'] or data.get('reviewHistory'))
    raw=(json.dumps(data,allow_nan=False,separators=(',',':'))+'\n').encode()
    (dest/(ticker+'.json')).write_bytes(raw)
    print(" "+ticker+":'sha256-"+base64.b64encode(hashlib.sha256(raw).digest()).decode()+"',")
