"""Offline optional installer: strictly isolated post-base SEC backend ONLY.

Do NOT call as part of base review installers or run against production.
The resulting optional runtime fails closed for every uncached SEC fetch
unless mode/epoch/store are confirmed. No local governor fallback.
"""
import ast
from pathlib import Path
import sys

MODULES=("sec_rtdb_gate.py","sec_rtdb_transport.py","sec_gate_runtime.py")

def install(root):
    root=Path(root)
    if any((root/x).exists() for x in MODULES):
        raise ValueError("Optional gate candidate already exists; stop.")
    files={n:(root/n).read_text() for n in ("sec_reliability.py","edgar.py","sec_fundamentals.py","sec_filing_details.py")}
    source=files["sec_reliability.py"]
    tree=ast.parse(source)
    found=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=="_fetch"]
    if len(found)!=1:
        raise ValueError("Unexpected SEC transport shape; stop.")
    node=found[0]
    old=ast.get_source_segment(source,node) or ""
    expected=("def _fetch(host,path,*,want_json):",
              "_OPENER.open(req,timeout=12)",
              "return _GOVERNOR.run(operation)")
    if not all(x in old for x in expected):
        raise ValueError("Unexpected SEC local transport; stop and review.")
    if source.count("return _fetch(host,path,want_json=True)")!=1 or source.count('return _fetch("https://www.sec.gov",path,want_json=False)')!=1:
        raise ValueError("Unexpected SEC request entrypoint; stop and review.")
    if "from sec_reliability import cached, request_json, request_bytes, shared_facts" not in files["edgar.py"]:
        raise ValueError("Base SEC reliability installer required first.")
    if "return request_json(host,path)" not in files["edgar.py"] or "return request_bytes(path)" not in files["edgar.py"]:
        raise ValueError("Unexpected EDGAR boundary; stop and review.")
    if "return edgar._fundamental_bytes(path)" not in files["sec_filing_details.py"]:
        raise ValueError("Unexpected filing boundary; stop and review.")
    # Strictly replace single network boundary. Preserve all existing cache,
    # path, contact helpers and old non-SEC code.
    lines=source.splitlines(keepends=True)
    candidate=''.join(lines[:node.lineno-1])+'''def _fetch(host,path,*,want_json):
    # Optional reviewed shared-gate mode never falls back to local SEC HTTP.
    from sec_gate_runtime import fetch
    return fetch(host,path,want_json=want_json)
'''+''.join(lines[node.end_lineno:])
    if "_OPENER.open" in candidate or "_GOVERNOR.run(" in candidate:
        raise ValueError("Unexpected remaining direct upstream operation.")
    code={n:Path(__file__).with_name(n).read_text() for n in MODULES}
    for text in (candidate,*code.values()):ast.parse(text)
    (root/"sec_reliability.py").write_text(candidate)
    for n,text in code.items():(root/n).write_text(text)

if __name__=="__main__":
    if len(sys.argv)!=2:raise SystemExit("Usage: python install_optional_sec_gate.py ISOLATED_BACKEND_DIR")
    install(sys.argv[1])
