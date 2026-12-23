"""Read-only, six official SEC documents; no account/API credentials."""
import datetime as dt, hashlib, json, os, pathlib, re, sys, time, urllib.error, urllib.request, zipfile
docs={
 "NVDA/primary-q4.htm":"https://www.sec.gov/Archives/edgar/data/1045810/000104581026000019/nvda-20260225.htm",
 "TSLA/primary-q4.htm":"https://www.sec.gov/Archives/edgar/data/1318605/000162828026003837/tsla-20260128.htm",
 "GOOGL/primary-q4.htm":"https://www.sec.gov/Archives/edgar/data/1652044/000165204426000012/goog-20260204.htm",
 "SOFI/primary-q4.htm":"https://www.sec.gov/Archives/edgar/data/1818874/000181887426000008/sofi-20260130.htm",
 "NVDA/prior-fy-xbrl.xml":"https://www.sec.gov/Archives/edgar/data/1045810/000104581026000021/nvda-20260125_htm.xml",
 "NVDA/prior-q3-xbrl.xml":"https://www.sec.gov/Archives/edgar/data/1045810/000104581025000230/nvda-20251026_htm.xml",
}
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*a,**kw):return None
contact=os.environ.get("DP_CAPITAL_SEC_CONTACT","").strip()
if not re.fullmatch(r"[!-~]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}",contact):raise SystemExit("STOP: Existing SEC contact unavailable.")
out=pathlib.Path(sys.argv[1]) if len(sys.argv)==2 else pathlib.Path("DP-Capital-SEC-Q4-Evidence.zip")
opener=urllib.request.build_opener(NoRedirect());rows=[]
with zipfile.ZipFile(out,"x",compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for name,url in docs.items():
  time.sleep(1.2);start=time.perf_counter();row={"file":name,"url":url}
  try:
   with opener.open(urllib.request.Request(url,headers={"User-Agent":"DP Capital "+contact,"Accept":"*/*"}),timeout=15) as response:raw=response.read(25_000_001)
   if len(raw)>25_000_000:raise ValueError("bound")
   z.writestr(name,raw);row.update(status="ok",bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest())
  except urllib.error.HTTPError as exc:
   row.update(status="http_error",http_status=exc.code)
   if exc.code in (403,429):
    print("SEC denied/rate-limited; stopping without retries.");break
  except (OSError,ValueError):row["status"]="unavailable"
  finally:
   row["elapsed_ms"]=round((time.perf_counter()-start)*1000,2);rows.append(row);print(name,row["status"])
 z.writestr("manifest.json",json.dumps({"asOf":dt.datetime.now(dt.timezone.utc).isoformat(),"requests":rows},indent=2))
print("Public SEC supplemental archive:",out.name)
