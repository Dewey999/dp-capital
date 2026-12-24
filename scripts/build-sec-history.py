"""Build pinned snapshots from local SEC files. Run from repository root.

Pass company_tickers.json, a directory mirroring data.sec.gov and ticker(s).
No network requests. Review generated diffs before release.
"""
import base64
import hashlib
import json
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path('integrations/fundamental').resolve()))
from sec_fundamentals import normalize

directory, root, *symbols = sys.argv[1:]
issuers = {r['ticker']: r['cik_str'] for r in json.loads(Path(directory).read_bytes()).values()}
script = Path('assets/js/market-intelligence.js')
fields = ('ticker source asOf partial identityVerified statementFreshness profile '
          'quarterly annual ttm health limitations').split()
for ticker in symbols:
    if not re.fullmatch('[A-Z]+', ticker):
        raise ValueError(ticker)
    cik = issuers[ticker]
    name = f'CIK{cik:010}.json'
    facts, profile = [json.loads((Path(root)/folder/name).read_bytes())
                      for folder in ('api/xbrl/companyfacts', 'submissions')]
    if int(profile['cik']) != cik or int(facts['cik']) != cik or ticker not in profile['tickers']:
        raise ValueError(f'Issuer mismatch for {ticker}')
    data = normalize(facts, profile, ticker, cik)
    rows = data['quarterly']
    latest = data['statementFreshness'].get('latestPeriodicFiling') or {}
    if (data['partial'] or data['identityVerified'] is not True or len(rows) != 8
            or latest.get('end') != rows[0]['end']
            or any(row.get('revenue') is None for row in rows)):
        print('Skipped incomplete history', ticker)
        continue
    raw = json.dumps({k:data[k] for k in fields}, separators=(',', ':'), allow_nan=False).encode()
    pin = base64.b64encode(hashlib.sha256(raw).digest()).decode()
    before, block = script.read_text().split('const fiHistoryPins={\n')
    block, after = block.split('};', 1)
    lines = [line.rstrip(',') for line in block.splitlines() if not line.startswith(f' {ticker}:')]
    lines.append(f" {ticker}:'sha256-{pin}'")
    Path(f'assets/sec/history/{ticker}.json').write_bytes(raw)
    script.write_text(before+'const fiHistoryPins={\n'+',\n'.join(sorted(lines))+'\n};'+after)
