import sys,json,glob
def rows(file):
    for line in open(file):
        if '"side":"put"' not in line and '"side": "put"' not in line:continue
        r=json.loads(line)
        yield (r['ticker'],r['date'],r['dte'],r['tier']),(r['k'],r['y'],r['p']['baseline'],r['p']['garch'],r['end'],r['terminal'],r['spot'],bool(r['shocked'] if 'shocked' in r else r['events']))
def check(original,files):
    old=dict(rows(original))
    assert len(old)==388381 and len(set(k[0] for k in old))==36
    for f in files:
        for k,v in rows(f):
            ref=old.pop(k)
            assert ref[:2]==v[:2] and ref[4:]==v[4:] and max(abs(v[i]-ref[i]) for i in [2,3])<1e-10,k
    assert not old,len(old)
if __name__=='__main__':
    check(sys.argv[1],glob.glob('runs/*.jsonl'))
    print('All 388,381 archived put rows matched, including strikes, labels and forecasts.')
