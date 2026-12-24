"""Offline installer only; run against freshly exported and reviewed serving source."""
import ast
from pathlib import Path
import sys

def once(text,old,new):
    if text.count(old)!=1: raise ValueError("Source shape differs; stop and inspect.")
    return text.replace(old,new,1)

def install(root):
    root=Path(root)
    main=root/"main.py"
    edgar=root/"edgar.py"
    module=root/"sec_fundamentals.py"
    precision=root/"ttm_source_reconciliation.py"
    scoped=root/"cost_scope_evidence.py"
    q4cf=root/"q4_cashflow_reconciliation.py"
    if module.exists() or precision.exists() or scoped.exists() or q4cf.exists(): raise ValueError("Existing candidate; stop.")
    a=main.read_text()
    b=edgar.read_text()
    a=once(a,"import edgar\n","import edgar\nimport sec_fundamentals\n")
    a=once(a,"'sec-financials',","'sec-financials','sec-fundamentals',")
    anchor="        if path=='sec-financials':return result(200,edgar.financials(data,uid))"
    a=once(a,anchor,anchor+"\n        if path=='sec-fundamentals':return result(200,sec_fundamentals.fundamentals(data,uid))")
    # Serve public SEC data without resolving extra Vault credentials. Existing route unchanged.
    old="""def _summary(cik):
    identifier = f'CIK{cik:010d}.json'
    raw = _request('https://data.sec.gov', '/api/xbrl/companyfacts/' + identifier)
    profile = _request('https://data.sec.gov', '/submissions/' + identifier)
"""
    # Do not put raw companyfacts payloads (up to 24MB each) in market's shared LRU.
    # Existing Earnings route and cache remain exactly as they are. The new endpoint
    # caches only the compact normalized response with the existing bounded cache.
    isolated="""_fundamental_submissions_locks = tuple(threading.Lock() for _ in range(32))

def _fundamental_facts(cik):
    identifier = f'CIK{cik:010d}.json'
    return _request('https://data.sec.gov', '/api/xbrl/companyfacts/' + identifier)

def _fundamental_submissions(cik):
    identifier = f'CIK{cik:010d}.json'
    def load():
        return _request('https://data.sec.gov', '/submissions/' + identifier)
    def valid(value):
        return isinstance(value, dict) and str(value.get('cik','')).lstrip('0') == str(cik) and isinstance(value.get('filings'),dict)
    with _fundamental_submissions_locks[cik % len(_fundamental_submissions_locks)]:
        return cached(('sec-fundamental-submissions-v1',cik),1800,load,cache_if=valid)

"""+old
    b=once(b,old,isolated)
    c=Path(__file__).with_name("sec_fundamentals.py").read_text()
    d=Path(__file__).with_name("ttm_source_reconciliation.py").read_text()
    e=Path(__file__).with_name("cost_scope_evidence.py").read_text()
    f=Path(__file__).with_name("q4_cashflow_reconciliation.py").read_text()
    for s in (a,b,c,d,e,f): ast.parse(s)
    main.write_text(a); edgar.write_text(b); module.write_text(c); precision.write_text(d); scoped.write_text(e); q4cf.write_text(f)

if __name__=="__main__":
    if len(sys.argv)!=2: raise SystemExit("Usage: python install_sec_fundamentals.py EXPORTED_BACKEND_DIRECTORY")
    install(sys.argv[1])
