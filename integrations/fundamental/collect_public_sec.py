"""Owner-run PUBLIC SEC evidence collection, no brokerage/AI/API keys or deployment."""
import datetime as dt
import hashlib
import io
import json
import os
from pathlib import Path
import re
import sys
import time
import urllib.error
import urllib.request
import zipfile

SYMBOLS={"NVDA":1045810,"SPCX":1181412,"TSLA":1318605,"GOOGL":1652044,"SOFI":1818874}
EXHIBITS={
    "NVDA":("000104581026000019","q4fy26pr.htm"),
    "TSLA":("000162828026003837","exhibit991.htm"),
    "GOOGL":("000165204426000012","googexhibit991q42025.htm"),
    "SOFI":("000181887426000008","a2025q4earningsrelease.htm"),
}
ACC=re.compile(r"^\d{10}-\d{2}-\d{6}$")
DOC=re.compile(r"^[A-Za-z0-9_.-]+$")
class Stop(Exception): pass
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

def collect(out, contact):
    if not re.fullmatch(r"[!-~]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}",contact):
        raise SystemExit("STOP: Existing SEC contact was not available; no requests were made.")
    if out.exists(): raise SystemExit("STOP: Output already exists; no requests were made.")
    opener=urllib.request.build_opener(NoRedirect())
    results={"asOf":dt.datetime.now(dt.timezone.utc).isoformat(),"symbols":SYMBOLS,"requests":[],"scope":"Official public SEC issuer filings only"}
    next_start=0
    seen={}
    with zipfile.ZipFile(out,"x",compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        def get(symbol,host,path,file):
            nonlocal next_start
            if host=="data.sec.gov":
                assert re.fullmatch(r"/(?:api/xbrl/companyfacts|submissions)/CIK\d{10}\.json",path)
            elif host=="www.sec.gov":
                assert re.fullmatch(r"/Archives/edgar/data/\d+/\d{18}/[A-Za-z0-9_.-]+",path)
            else: raise ValueError("Not an SEC source")
            url="https://"+host+path
            if url in seen: return seen[url]
            time.sleep(max(0,next_start-time.monotonic())); next_start=time.monotonic()+1.2
            start=time.perf_counter(); record={"symbol":symbol,"url":url,"file":file}
            try:
                request=urllib.request.Request(url,headers={"User-Agent":"DP Capital "+contact,"Accept":"*/*"})
                with opener.open(request,timeout=15) as response:
                    payload=response.read(25_000_001)
                if len(payload)>25_000_000: raise ValueError("size bound")
                if host=="data.sec.gov":
                    obj=json.loads(payload)
                    if str(obj.get("cik","")).lstrip("0")!=str(SYMBOLS[symbol]): raise ValueError("CIK mismatch")
                z.writestr(file,payload)
                record.update(status="ok",bytes=len(payload),sha256=hashlib.sha256(payload).hexdigest())
                seen[url]=payload if host=="data.sec.gov" else b""
                return payload
            except urllib.error.HTTPError as exc:
                record.update(status="http_error",http_status=exc.code)
                if exc.code in (403,429): raise Stop("SEC denied or rate-limited access; stopped, no retries.")
            except (OSError,ValueError,TypeError):
                record["status"]="unavailable"
            finally:
                record["elapsed_ms"]=round((time.perf_counter()-start)*1000,2)
                results["requests"].append(record)
                print(symbol,record["status"],record["elapsed_ms"],"ms",flush=True)
            return None
        try:
            for symbol,cik in SYMBOLS.items():
                marker=f"CIK{cik:010d}.json"
                get(symbol,"data.sec.gov","/api/xbrl/companyfacts/"+marker,f"{symbol}/companyfacts.json")
                raw=get(symbol,"data.sec.gov","/submissions/"+marker,f"{symbol}/submissions.json")
                if not raw: continue
                recent=json.loads(raw).get("filings",{}).get("recent",{})
                keys=("form","accessionNumber","filingDate","reportDate","primaryDocument","items")
                rows=[]
                for form,acc,filed,report,doc,items in zip(*(recent.get(k,[]) for k in keys)):
                    if not isinstance(acc,str) or not ACC.fullmatch(acc) or not isinstance(doc,str): continue
                    filename=doc.rsplit("/",1)[-1]
                    if not DOC.fullmatch(filename) or filename in (".",".."): continue
                    rows.append((form,acc,filed,report,filename,items))
                rows.sort(key=lambda r:(r[2],r[1]),reverse=True)
                chosen=[]
                # Recent periodic report: raw XBRL + labels. Only a bounded sample.
                for row in [r for r in rows if r[0] in ("10-Q","10-K")][:1]:
                    form,acc,filed,report,doc,items=row
                    if doc.endswith(".htm"):
                        stem=doc[:-4]
                        for name in (stem+"_htm.xml",stem+"_lab.xml"):
                            chosen.append((acc,name))
                # Real Form 4 sample and one reported beneficial holding.
                for row in [r for r in rows if r[0]=="4"][:3]+[r for r in rows if r[0] in ("SC 13D","SC 13G","SCHEDULE 13D","SCHEDULE 13G","SC 13D/A","SC 13G/A","SCHEDULE 13D/A","SCHEDULE 13G/A")][:1]:
                    if row[4].endswith(".xml"): chosen.append((row[1],row[4]))
                # Latest completed-results filing, and latest annual filing's direct public statement.
                for row in [r for r in rows if r[0]=="8-K" and isinstance(r[5],str) and "2.02" in [x.strip() for x in r[5].split(",")]][:2]:
                    if row[4].endswith(".htm"): chosen.append((row[1],row[4]))
                for acc,name in list(dict.fromkeys(chosen)):
                    base=f"/Archives/edgar/data/{cik}/{acc.replace('-','')}/"
                    get(symbol,"www.sec.gov",base+name,f"{symbol}/filings/{acc}/{name}")
                if symbol in EXHIBITS:
                    acc,name=EXHIBITS[symbol]
                    get(symbol,"www.sec.gov",f"/Archives/edgar/data/{cik}/{acc}/{name}",f"{symbol}/official-release/{name}")
                seen.clear()
        except Stop as exc:
            results["stopReason"]=str(exc)
            print(str(exc))
        finally:
            z.writestr("manifest.json",json.dumps(results,indent=2,sort_keys=True))
    print("Public SEC evidence archive:",out.name)

if __name__=="__main__":
    out=Path(sys.argv[1]) if len(sys.argv)==2 else Path("DP-Capital-Public-SEC-Validation.zip")
    collect(out,os.environ.get("DP_CAPITAL_SEC_CONTACT","").strip())
