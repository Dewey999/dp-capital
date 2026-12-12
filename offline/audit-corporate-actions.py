"""Read-only corporate-action audit. Detect changes in price adjustment basis.
Provider spin-off adjusted history is a retrospective diagnostic, not an option deliverable.
Never overwrite original panel or infer that absence of a flag guarantees action-free data.
"""
import json, math, os, sys, hashlib, urllib.parse, urllib.request, importlib.util
from pathlib import Path
from statistics import median

MANUAL={"HON":{"2025-10-30":"OCC 57524; prior distribution",
               "2026-06-29":"SEC 773840/000077384026000084; spin-off and reverse split"},
        "FDX":{"2026-06-01":"SEC 1048911/000110465926068519; OCC 58957; spin-off"}}
FIELDS=("open","high","low","close")
def helper():
    spec=importlib.util.spec_from_file_location("fetch",Path(__file__).with_name("fetch-predictive-panel.py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
def write(path,obj):
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,"w") as f:json.dump(obj,f,allow_nan=False)
def pages(url,query,key,secret):
    query=dict(query);tokens=set()
    for _ in range(40):
        req=urllib.request.Request(url+"?"+urllib.parse.urlencode(query),headers={"APCA-API-KEY-ID":key,"APCA-API-SECRET-KEY":secret})
        with urllib.request.urlopen(req,timeout=45) as res:p=json.load(res)
        yield p
        token=p.get("next_page_token")
        if not token:return
        if token in tokens:raise ValueError("Repeated page token")
        tokens.add(token);query["page_token"]=token
    raise ValueError("Page cap exceeded")
def audit(original,adjusted,t):
    assert len(original)==len(adjusted) and [b["date"] for b in original]==[b["date"] for b in adjusted],t
    flags={};prev=None
    for a,b in zip(original,adjusted):
        ratios=[math.log(b[k]/a[k]) for k in FIELDS]
        assert all(math.isfinite(x) for x in ratios)
        # Price proportionality within 0.5%; fail closed on inconsistent field adjustments.
        assert max(ratios)-min(ratios)<.005,(t,a["date"],"nonproportional prices")
        ratio=median(ratios)
        if prev is not None and abs(ratio-prev)>.005:
            flags[a["date"]]={"status":"unresolved_adjustment_boundary","ratio_change_pct":100*math.expm1(ratio-prev)}
        prev=ratio
    days={b["date"] for b in original}
    for d,source in MANUAL.get(t,{}).items():
        if original[0]["date"]<=d<=original[-1]["date"]:
            assert d in days,(t,d,"confirmed action date missing")
            flags[d]={**flags.get(d,{}),"status":"documented_corporate_action","source":source}
    return dict(sorted(flags.items()))
def run(source,dest):
    raw=Path(source).read_bytes();panel=json.loads(raw)
    rows={p["ticker"]:[] for p in panel}
    assert len(rows)==len(panel)
    dates=[b["date"] for p in panel for b in p["bars"]]
    key,secret=helper().credentials()
    query={"symbols":",".join(rows),"start":min(dates)+"T00:00:00Z","end":max(dates)+"T23:59:59Z","timeframe":"1Day","feed":"iex","adjustment":"split,spin-off","limit":10000}
    for p in pages("https://data.alpaca.markets/v2/stocks/bars",query,key,secret):
        for t,bs in (p.get("bars") or {}).items():
            assert t in rows
            rows[t].extend({"date":b["t"][:10],"open":b["o"],"high":b["h"],"low":b["l"],"close":b["c"]} for b in bs)
    for a in rows.values():a.sort(key=lambda x:x["date"])
    flags={p["ticker"]:audit(p["bars"],rows[p["ticker"]],p["ticker"]) for p in panel}
    payload={"schema":1,"source":"Alpaca IEX split vs split,spin-off","primarySHA256":hashlib.sha256(raw).hexdigest(),"boundaries":flags,
        "warning":"Retrospective adjustment-ratio screen (>0.5% log step) plus documented dates; incomplete for small actions, missing provider records and non-spin-off distributions. Unresolved dates are quarantined, not classified as confirmed actions."}
    write(dest,payload)
    for t,a in flags.items():
        for d,v in a.items():print(t,d,json.dumps(v))
    print("Securities:",len(rows),"boundaries:",sum(map(len,flags.values())))
def self_test():
    a=[dict(date=str(i),open=100,high=105,low=95,close=101) for i in range(4)]
    b=[{k:v*(.8 if i<2 else 1) if k in FIELDS else v for k,v in x.items()} for i,x in enumerate(a)]
    assert list(audit(a,b,"TEST"))==["2"]
    assert not audit(a,a,"TEST")
    print("Corporate-action ratio boundary and unchanged-history tests passed")
if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:self_test()
    else:run(*sys.argv[1:])
