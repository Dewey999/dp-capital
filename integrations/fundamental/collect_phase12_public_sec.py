"""Bounded read-only official PUBLIC SEC collection, Phase12.
Only public SEC host URLs, no cloud config, no credential file or user data.
Frozen symbols, exact report dates/accessions and primary filenames from SEC.
Four archives grouped by preassigned cohort; no replacement after outcomes.
"""
import datetime as dt, hashlib, json, os, pathlib, re, sys, time, urllib.error, urllib.request, zipfile
DEV={"AMD":2488,"AVGO":1730168,"ARM":1973239,"SAP":1000184,"C":831001,"ALL":899051,"DUK":1326160,"BA":12927,"ABBV":1551152,"PG":80424,"CVX":93410,"F":37996}
IND={"INTC":50863,"ASML":937966,"NVO":353278,"HSBC":1089113,"GS":886982,"O":726728,"GE":40545,"HON":773840,"MRK":310158,"TGT":27419,"SLB":87347,"RY":1000275}
CUTOFF="2026-12-23"
ACC=re.compile(r"^\d{10}-\d{2}-\d{6}$"); DOC=re.compile(r"^[A-Za-z0-9_.-]+[.]htm$")
class Stop(Exception): pass
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def date(v):
    try:return dt.date.fromisoformat(v).isoformat()==v
    except (TypeError,ValueError):return False
def main():
    mail=os.environ.get("DP_CAPITAL_SEC_CONTACT","").strip()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[A-Za-z]{2,}",mail):raise SystemExit("STOP: Enter a legitimate SEC contact email first.")
    folder=pathlib.Path(sys.argv[1] if len(sys.argv)==2 else os.path.expanduser("~"))
    groups=[("development-A",dict(list(DEV.items())[:6])),("development-B",dict(list(DEV.items())[6:])),("independent-A",dict(list(IND.items())[:6])),("independent-B",dict(list(IND.items())[6:]))]
    paths=[folder/f"DP-Fundamental-P12-{label}.zip" for label,_ in groups]+[folder/"DP-Fundamental-P12-targeted.zip"]
    if any(p.exists() for p in paths):raise SystemExit("STOP: Output already exists. Preserve previous capture; no requests made.")
    opener=urllib.request.build_opener(NoRedirect());memo={};next_start=0;requests_total=0
    def get(z,manifest,sym,cik,url,name,kind,identity=False,cap=25_000_000):
        nonlocal next_start,requests_total
        if not (url.startswith("https://data.sec.gov/") and re.fullmatch(r"https://data[.]sec[.]gov/(?:api/xbrl/companyfacts|submissions)/CIK\d{10}[.]json",url) or re.fullmatch(r"https://www[.]sec[.]gov/Archives/edgar/data/\d+/\d{18}/[A-Za-z0-9_.-]+",url)):raise ValueError("Unapproved source")
        if not name.startswith(sym+"/") or ".." in name or name.startswith("/"):raise ValueError("Unapproved member")
        if url in memo:return None
        if requests_total>=104:raise Stop("Bounded request ceiling reached.")
        time.sleep(max(0,next_start-time.monotonic()));next_start=time.monotonic()+1.1
        requests_total+=1;memo[url]=True;start=time.perf_counter();r={"symbol":sym,"cik":cik,"url":url,"file":name,"kind":kind}
        try:
            req=urllib.request.Request(url,headers={"User-Agent":"DP Capital "+mail,"Accept":"*/*"})
            with opener.open(req,timeout=35) as response:
                raw=response.read(cap+1)
            if not 0<len(raw)<=cap:raise ValueError("size bound")
            if identity:
                obj=json.loads(raw)
                if str(obj.get("cik","")).lstrip("0")!=str(cik):raise ValueError("CIK mismatch")
                if kind=="submissions" and sym not in (obj.get("tickers") or []):raise ValueError("Ticker mismatch")
            if kind in ("instance","primary","targeted") and not raw.lstrip().startswith(b"<"):raise ValueError("Non-document response")
            z.writestr(name,raw);r.update(status="ok",bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest());return raw
        except urllib.error.HTTPError as e:
            r.update(status="http_error",http_status=e.code)
            if e.code in (403,429):raise Stop("SEC denied or rate-limited access. Stopped without retry.")
        except (OSError,ValueError,TypeError):r["status"]="unavailable"
        finally:
            r["elapsed_ms"]=round((time.perf_counter()-start)*1000,2);manifest["requests"].append(r);print(sym,kind,r["status"],flush=True)
        return None
    def capture(z,m,sym,cik):
        c=f"CIK{cik:010d}.json";base="https://data.sec.gov/"
        sub=get(z,m,sym,cik,base+"submissions/"+c,sym+"/submissions.json","submissions",True)
        if not sub:return
        get(z,m,sym,cik,base+"api/xbrl/companyfacts/"+c,sym+"/companyfacts.json","companyfacts",True)
        obj=json.loads(sub);r=obj["filings"]["recent"]
        rows=[]
        for form,accession,filed,end,primary in zip(*(r.get(k,[]) for k in ("form","accessionNumber","filingDate","reportDate","primaryDocument"))):
            if form not in ("10-Q","10-K","20-F","40-F") or not ACC.fullmatch(accession or "") or not date(filed) or not date(end) or end>filed or filed>CUTOFF or not DOC.fullmatch(primary or ""):continue
            rows.append((end,filed,accession,form,primary))
        rows.sort(reverse=True)
        selected=rows[:1]+[x for x in rows if x[3] in ("10-K","20-F","40-F")][:1]
        # Only latest and latest annual exact original filings. No generic 6-K discovery by date.
        for end,filed,acc,form,doc in dict.fromkeys(selected):
            n=doc[:-4]+"_htm.xml"
            url=f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-','')}/{n}"
            get(z,m,sym,cik,url,f"{sym}/filings/{acc}/{n}","instance",cap=25_000_000)
    stopped=False
    for (label,symbols),path in zip(groups,paths):
        if stopped:break
        m={"version":"phase12","cohort":label,"symbols":symbols,"asOf":CUTOFF,"capturesUtc":dt.datetime.now(dt.timezone.utc).isoformat(),"requests":[]}
        with zipfile.ZipFile(path,"x",zipfile.ZIP_DEFLATED,compresslevel=7) as z:
            try:
                for sym,cik in symbols.items():capture(z,m,sym,cik)
            except Stop as e:stopped=True;m["stopReason"]=str(e);print(str(e),flush=True)
            finally:z.writestr("manifest.json",json.dumps(m,indent=2,sort_keys=True))
        print("CREATED",path.name,path.stat().st_size,"bytes",flush=True)
    if not stopped:
        # Narrow old-cohort statement verification, not a general crawl.
        target=[("BRK-B",1067983,"000119312526452412","brka-20260930.htm"),
                ("BAC",70858,"000007085826000548","bac-20260930.htm"),
                ("META",1326801,"000162828026050705","meta-20260630_htm.xml"),
                ("META",1326801,"000162828025047240","meta-20250930_htm.xml")]
        m={"version":"phase12","cohort":"targeted","asOf":CUTOFF,"symbols":{"BRK-B":1067983,"BAC":70858,"META":1326801},"requests":[]}
        with zipfile.ZipFile(paths[-1],"x",zipfile.ZIP_DEFLATED,compresslevel=7) as z:
            try:
                for sym,cik,acc,doc in target:get(z,m,sym,cik,f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/{doc}",f"{sym}/{acc}/{doc}","targeted")
            except Stop as e:m["stopReason"]=str(e);print(str(e))
            finally:z.writestr("manifest.json",json.dumps(m,indent=2,sort_keys=True))
        print("CREATED",paths[-1].name,paths[-1].stat().st_size,"bytes",flush=True)
    print("Finished",requests_total,"public requests. Upload the completed ZIPs only. No cloud configuration was read or changed.")
if __name__=="__main__":main()
