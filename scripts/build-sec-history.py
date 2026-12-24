"""Build pinned history from SEC files. Run from repository root.

Pass company_tickers.json and a folder containing SEC companyfacts.zip and
submissions.zip (or an extracted data.sec.gov mirror). Omit tickers to process
the directory. Use --missing to preserve existing reviewed files.
"""
import argparse
import base64
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import sys
from zipfile import ZipFile

sys.path.insert(0, str(Path('integrations/fundamental').resolve()))
from sec_fundamentals import normalize

FIELDS = ('ticker source asOf partial identityVerified statementFreshness profile '
          'quarterly annual ttm health limitations').split()
SCRIPT = Path('assets/js/market-intelligence.js')
HISTORY = Path('assets/sec/history')


def source(root, folder, archive):
    path = root/archive
    if path.exists():
        return ZipFile(path).read
    return lambda name: (root/folder/name).read_bytes()


def initialize(root):
    global facts_file, profile_file
    facts_file = source(root, 'api/xbrl/companyfacts', 'companyfacts.zip')
    profile_file = source(root, 'submissions', 'submissions.zip')


def build(item):
    ticker, cik = item
    name = f'CIK{cik:010}.json'
    try:
        profile = json.loads(profile_file(name))
        facts = json.loads(facts_file(name))
    except (FileNotFoundError, KeyError):
        return ticker, None
    if (str(profile.get('cik')).lstrip('0') != str(cik) or str(facts.get('cik')).lstrip('0') != str(cik)
            or ticker not in (profile.get('tickers') or [])):
        return ticker, None
    data = normalize(facts, profile, ticker, cik)
    rows = data['quarterly'] or data['annual']
    latest = (data.get('statementFreshness') or {}).get('latestPeriodicFiling') or {}
    if (data['partial'] or data.get('identityVerified') is not True or not rows
            or latest.get('end') != rows[0]['end']
            or any(r.get('revenue') is None for r in rows)):
        return ticker, None
    raw = json.dumps({k:data[k] for k in FIELDS}, separators=(',', ':'), allow_nan=False).encode()
    return ticker, raw


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('root', type=Path)
    parser.add_argument('symbols', nargs='*')
    parser.add_argument('--missing', action='store_true')
    args = parser.parse_args()
    issuers = {r['ticker']: int(r['cik_str']) for r in json.loads(args.directory.read_bytes()).values()}
    before, block = SCRIPT.read_text().split('const fiHistoryPins=')
    block, after = block.split(';', 1)
    pins = {}
    for letter, digest in json.loads(block).items():
        raw = (HISTORY.parent/'pins'/f'{letter}.json').read_bytes()
        if digest != 'sha256-'+base64.b64encode(hashlib.sha256(raw).digest()).decode():
            raise ValueError(f'Changed history index {letter}')
        pins.update(json.loads(raw))
    jobs = []
    for ticker in args.symbols or issuers:
        if not re.fullmatch('[A-Z]+(?:-[A-Z]+)?', ticker):
            if args.symbols:
                raise ValueError(ticker)
            continue
        if not (args.missing and ticker in pins):
            jobs.append((ticker, issuers[ticker]))
    count = 0
    with ProcessPoolExecutor(max_workers=2, initializer=initialize, initargs=(args.root,)) as pool:
        for i, (ticker, raw) in enumerate(pool.map(build, jobs, chunksize=4), 1):
            if raw:
                pin = base64.b64encode(hashlib.sha256(raw).digest()).decode()
                pins[ticker] = 'sha256-'+pin
                (HISTORY/f'{ticker}.json').write_bytes(raw)
                count += 1
            elif args.symbols:
                print('Skipped incomplete or unverified history', ticker)
            if i % 500 == 0:
                print(i, 'checked,', count, 'saved', flush=True)
    index = {}
    for letter in sorted({key[0] for key in pins}):
        shard = {k:v for k,v in sorted(pins.items()) if k.startswith(letter)}
        raw = json.dumps(shard, separators=(',', ':')).encode()
        (HISTORY.parent/'pins'/f'{letter}.json').write_bytes(raw)
        index[letter] = 'sha256-'+base64.b64encode(hashlib.sha256(raw).digest()).decode()
    SCRIPT.write_text(before+'const fiHistoryPins='+json.dumps(index,separators=(',',':'))+';'+after)
    print(len(jobs), 'checked,', count, 'saved')


if __name__ == '__main__':
    main()
