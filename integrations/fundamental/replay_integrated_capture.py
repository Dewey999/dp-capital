"""Offline end-to-end SEC route-function replay against exact owner public data.
NO actual auth or network; frozen archived source only. Never extracts arbitrary ZIP.
"""
import argparse, importlib, importlib.util, json, math, os, pathlib, re, shutil, sys, tempfile, time, types
from collections import Counter
from urllib.parse import urlsplit
from compare_sec_versions import OwnerCapture, UNIVERSE
from install_sec_fundamentals import install as install_core
from install_sec_filing_details import install as install_filing
from install_sec_reliability import install as install_reliability

def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

def replay(capture,archive_dir,out_dir,supplement_sources=None):
 out={}
 for service in ("dpCapitalV1Api","dpCapitalVaultPilot"):
  with tempfile.TemporaryDirectory(prefix="dp-sec-replay-") as td:
   root=pathlib.Path(td)
   for name in ("main.py","edgar.py"):shutil.copyfile(archive_dir/service/name,root/name)
   install_core(root);install_filing(root);install_reliability(root)
   market=types.ModuleType("market")
   market.TICKER=re.compile(r"^[A-Z0-9.\-]{1,16}$")
   market.number=lambda n:type(n) in (int,float) and math.isfinite(n)
   market.cached=lambda k,t,f,**kw:f()
   market.get_json=lambda *a,**kw:(_ for _ in ()).throw(RuntimeError("Network disabled"))
   previous={k:sys.modules.get(k) for k in ("market","edgar","sec_reliability","sec_fundamentals","sec_filing_details","filing_extract","beneficial_extract","reported_q4_eps","exhibit_discovery","q4_exhibit_validation","ttm_source_reconciliation")}
   sys.modules["market"]=market
   for k in previous:
    if k!="market":sys.modules.pop(k,None)
   sys.path.insert(0,str(root))
   try:
    rel=importlib.import_module("sec_reliability")
    byurl={r["url"]:r for r in capture.records.values() if r.get("status")=="ok"}
    requests=Counter()
    supplement={r['url']:raw for raw,r in (supplement_sources or {}).values()}
    def read(host,path):
     url=host+path
     if url in supplement:
      requests[url]+=1;return supplement[url]
     record=byurl.get(url)
     if not record:raise RuntimeError("Request not in verified capture")
     requests[url]+=1
     return capture.z.read(record["file"])
    rel.request_json=lambda host,path:json.loads(read(host,path))
    rel.request_bytes=lambda path:read("https://www.sec.gov",path)
    edgar=importlib.import_module("edgar")
    edgar._directory=lambda:dict(UNIVERSE)
    core=importlib.import_module("sec_fundamentals")
    filing=importlib.import_module("sec_filing_details")
    old=load("frozen_legacy_for_replay",archive_dir/service/"edgar.py")
    old._request=lambda host,path:json.loads(read(host,path))
    out[service]={}
    for ticker,cik in UNIVERSE.items():
     before=old._summary(cik)
     after=edgar._summary(cik)
     assert before==after,(service,ticker,"legacy summary changed")
     # cold endpoint calls in sequence with real source capture, then warm exact results.
     requests.clear()
     t=time.perf_counter();statement=core.fundamentals({"target":ticker},"mock-user")
     cold_core=(time.perf_counter()-t)*1000
     payload={"target":ticker}
     if supplement_sources and statement.get("annual"):
      end=statement["annual"][0]["end"]
      if any(r.get("end")==end and r.get("dilutedEps") is None for r in statement["quarterly"]):payload["q4End"]=end
     t=time.perf_counter();detail=filing.enrich(payload,"mock-user")
     cold_filing=(time.perf_counter()-t)*1000
     cold_requests=sum(requests.values())
     t=time.perf_counter();warm_core=core.fundamentals({"target":ticker},"second-mock-user");warm_detail=filing.enrich(payload,"second-mock-user")
     warm_ms=(time.perf_counter()-t)*1000
     assert statement==warm_core and detail==warm_detail,(service,ticker,"warm output changed")
     assert sum(requests.values())==cold_requests,(service,ticker,"warm unexpectedly refetched")
     assert statement.get("ticker")==ticker and detail.get("ticker")==ticker
     assert not statement.get("partial") and not detail.get("partial")
     out[service][ticker]={"legacy_exact":True,"cold_core_replay_ms":round(cold_core,3),"cold_filing_replay_ms":round(cold_filing,3),"warm_both_replay_ms":round(warm_ms,3),"cold_facts_and_filing_requests_after_legacy":cold_requests,"warm_additional_requests":0,"q4_requested":payload.get("q4End"),"q4_reported":detail.get("reportedQuarterlyEps",[])}
     if service=="dpCapitalV1Api":
      combined={**statement,**{k:detail[k] for k in ("segments","segmentReconciliation","segmentPeriod","insiders","ownership","earningsEvents","filings","reportedQuarterlyEps") if k in detail}}
      combined["limitations"]=list(statement.get("limitations",[]))+list(detail.get("limitations",[]))
      combined["fixtureOnly"]=True
      combined["company"]={"NVDA":"NVIDIA Corporation","SPCX":"Space Exploration Technologies","TSLA":"Tesla","GOOGL":"Alphabet Class A","SOFI":"SoFi Technologies"}[ticker]
      (out_dir/(ticker+"-actual-replay.json")).write_text(json.dumps(combined,indent=2,ensure_ascii=False,allow_nan=False)+"\n")
   finally:
    sys.path.remove(str(root))
    for k,v in previous.items():
     if v is None:sys.modules.pop(k,None)
     else:sys.modules[k]=v
 return out

def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument("--owner-zip",type=pathlib.Path,required=True);p.add_argument("--q4-zip",type=pathlib.Path);p.add_argument("--archived-backends",type=pathlib.Path,required=True);p.add_argument("--output-dir",type=pathlib.Path,required=True)
 a=p.parse_args();a.output_dir.mkdir(parents=True,exist_ok=True)
 c=OwnerCapture(a.owner_zip);sources=None
 if a.q4_zip:
  os.environ["DP_OWNER_SEC_ARCHIVE"]=str(a.owner_zip.resolve())
  os.environ["DP_OWNER_Q4_ARCHIVE"]=str(a.q4_zip.resolve())
  from validate_q4_supplement import verify
  sources,_,validated=verify()
  assert len(validated)==4
 try:r=replay(c,a.archived_backends,a.output_dir,sources)
 finally:c.close()
 (a.output_dir/"integrated-replay-results.json").write_text(json.dumps(r,indent=2)+"\n")
 print(json.dumps(r,indent=2))
if __name__=="__main__":main()
