"""Apply to a clean working copy of backend source. No deploy or network access."""
from pathlib import Path
import sys

root = Path(sys.argv[1])
market = root / 'market.py'
source = market.read_text()
anchor = "def fetch_intraday(data, uid='test'):\n"
if source.count(anchor) != 1 or 'week-v1' in source or (root/'weekly_bars.py').exists():
    raise SystemExit('Unexpected or already patched market.py. Inspect the source before applying.')
for required in ('def valid_intraday_bars(', 'def cached(', 'def provider('):
    if required not in source:
        raise SystemExit('Missing dependency ' + required)
patched = source.replace(anchor, anchor + """    if data.get('chartVersion') == 'week-v1':
        from weekly_bars import fetch_week
        return fetch_week(data, uid)
""")
module = Path(__file__).with_name('weekly_bars.py').read_text()
compile(patched, 'market.py', 'exec')
compile(module, 'weekly_bars.py', 'exec')
(root/'weekly_bars.py').write_text(module)
market.write_text(patched)
