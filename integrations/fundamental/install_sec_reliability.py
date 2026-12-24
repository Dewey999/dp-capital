"""Offline review installer; run AFTER the approved core and filing route installers.
No deployment, credentials, production account access or network.
Stops on incompatible source. Only SEC adapter/modules are changed.
"""
import ast
import sys
from pathlib import Path


def once(s,old,new):
    if s.count(old)!=1:raise ValueError("Unexpected source anchor; stop and review: "+old[:70])
    return s.replace(old,new,1)


def replace_function(source,name,body):
    tree=ast.parse(source)
    found=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name==name]
    if len(found)!=1:raise ValueError("Unexpected SEC function: "+name)
    node=found[0]
    parts=source.splitlines(keepends=True)
    return ''.join(parts[:node.lineno-1])+body.rstrip()+"\n"+''.join(parts[node.end_lineno:])


def route_import(source):
    # A deployment archive may expose either market.cached signature; leave both
    # unchanged and use a dedicated public-data cache for SEC-only paths.
    old="    from market import TICKER,cached\n"
    new="    from market import TICKER\n    from sec_reliability import cached\n"
    if old in source:return once(source,old,new)
    if source.count(new)==1:return source
    raise ValueError("Unexpected SEC route cache import.")


def install(root):
    root=Path(root)
    files={name:(root/name).read_text() for name in ("edgar.py","sec_fundamentals.py","sec_filing_details.py")}
    module=root/"sec_reliability.py"
    if module.exists():raise ValueError("Existing SEC reliability candidate.")
    edgar=files["edgar.py"]
    edgar=once(edgar,"from market import TICKER, cached, get_json, number\n",
       "from market import TICKER, number\nfrom sec_reliability import cached, request_json, request_bytes, shared_facts\n")
    edgar=replace_function(edgar,"_request",'''def _request(host,path):
    return request_json(host,path)
''')
    edgar=replace_function(edgar,"_fundamental_facts",'''def _fundamental_facts(cik):
    identifier=f'CIK{cik:010d}.json'
    return shared_facts(('sec-companyfacts-flight',cik),lambda:
        _request('https://data.sec.gov','/api/xbrl/companyfacts/'+identifier))
''')
    edgar=replace_function(edgar,"_fundamental_submissions",'''def _fundamental_submissions(cik):
    identifier=f'CIK{cik:010d}.json'
    def load():
        return _request('https://data.sec.gov','/submissions/'+identifier)
    def valid(value):
        return isinstance(value,dict) and str(value.get('cik','')).lstrip('0')==str(cik) and isinstance(value.get('filings'),dict)
    return cached(('sec-fundamental-submissions-v1',cik),1800,load,cache_if=valid)


def _fundamental_bytes(path):
    return request_bytes(path)
''')
    # Legacy summaries use the exact same raw official facts/submissions but
    # concurrent demand may coalesce loads. Never persist giant raw facts.
    edgar=once(edgar,"    raw = _request('https://data.sec.gov', '/api/xbrl/companyfacts/' + identifier)\n    profile = _request('https://data.sec.gov', '/submissions/' + identifier)\n",
        "    raw = _fundamental_facts(cik)\n    profile = _fundamental_submissions(cik)\n")
    # Remove obsolete private pacing locks; no remaining code may reference
    # these. Stripe removal is not needed for any non-SEC module.
    for marker in ("_LOCK = threading.Lock()\n_next_request = 0\n","_fundamental_submissions_locks = tuple(threading.Lock() for _ in range(32))\n"):
        if marker in edgar:edgar=once(edgar,marker,"")
    files["edgar.py"]=edgar
    core=route_import(files["sec_fundamentals.py"])
    # Existing stripe lock serializes failed followers into consecutive cold
    # reloads. A real shared flight broadcasts partial/failure too. Remove only
    # the exact old wrapper; no normalization or response shape changes.
    core_lines=core.splitlines(keepends=True)
    hits=[i for i,l in enumerate(core_lines) if l.startswith("    with _LOCKS[cik%len(_LOCKS)]:")]
    if len(hits)==1:
        i=hits[0];core_lines.pop(i)
        while i<len(core_lines) and core_lines[i].startswith("        "):
            core_lines[i]=core_lines[i][4:];i+=1
        core=''.join(core_lines)
    elif hits:raise ValueError("Unexpected SEC stripe wrapper.")
    if "_LOCKS = tuple(threading.Lock() for _ in range(32))\n" in core:
        core=once(core,"_LOCKS = tuple(threading.Lock() for _ in range(32))\n","")
    files["sec_fundamentals.py"]=core
    filings=route_import(files["sec_filing_details.py"])
    filings=replace_function(filings,"_bytes",'''def _bytes(path):
    import edgar
    return edgar._fundamental_bytes(path)
''')
    files["sec_filing_details.py"]=filings
    for text in files.values():ast.parse(text)
    code=Path(__file__).with_name("sec_reliability.py").read_text();ast.parse(code)
    if "edgar._LOCK" in files["sec_filing_details.py"] or "edgar._next_request" in files["sec_filing_details.py"]:raise ValueError("Obsolete SEC transport path remains")
    for name,text in files.items():(root/name).write_text(text)
    module.write_text(code)

if __name__=="__main__":
    if len(sys.argv)!=2:raise SystemExit("Usage: python install_sec_reliability.py EXPORTED_CANDIDATE_BACKEND_DIRECTORY")
    install(sys.argv[1])
