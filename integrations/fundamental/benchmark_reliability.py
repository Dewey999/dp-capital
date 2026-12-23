"""Offline same-payload cache microbenchmark. No SEC calls, credentials, holdout."""
import argparse
import importlib.util
import json
import pathlib
import statistics
import threading
import time
from concurrent.futures import ThreadPoolExecutor

from sec_reliability import SingleFlight

base=pathlib.Path(__file__).resolve().parent.parent
ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument("--fixture",type=pathlib.Path,default=base/"fundamental-phase2-evidence"/"nvda-official-preview.json")
ap.add_argument("--legacy-market",type=pathlib.Path,default=base/"grok-backend"/"authoritative"/"dpCapitalV1Api"/"market.py")
a=ap.parse_args()
payload=json.loads(a.fixture.read_text())
spec=importlib.util.spec_from_file_location("legacy_market_cache",a.legacy_market)
legacy=importlib.util.module_from_spec(spec);spec.loader.exec_module(legacy)
new=SingleFlight()
N=2000
def cold_run(cache,trial):
    n=12;calls=0;lock=threading.Lock();barrier=threading.Barrier(n)
    def worker(i):
        barrier.wait()
        def upstream():
            nonlocal calls
            with lock:calls+=1
            time.sleep(.05) # Mock—not an HTTP test.
            return payload
        out=cache(("burst",trial),30,upstream)
        assert out==payload
    start=time.perf_counter()
    with ThreadPoolExecutor(max_workers=n) as pool:list(pool.map(worker,range(n)))
    return {"calls":calls,"wall_ms":(time.perf_counter()-start)*1000}
def warm(cache,key):
    cache(key,600,lambda:payload)
    samples=[]
    for _ in range(N):
        t=time.perf_counter_ns()
        row=cache(key,600,lambda:(_ for _ in ()).throw(AssertionError("unexpected load")))
        samples.append((time.perf_counter_ns()-t)/1000)
        assert row==payload
    vals=sorted(samples)
    return {"n":N,"p50_microseconds":statistics.median(vals),"p95_microseconds":vals[int(.95*N)-1]}
old=legacy.cached;candidate=new.get
out={
 "fixture_bytes_compact":len(json.dumps(payload,separators=(",",":"),ensure_ascii=False).encode("utf-8")),
 "burst_mock_delay_ms":50,"concurrent_callers":12,
 "legacy_cold_burst":[cold_run(old,i) for i in range(5)],
 "phase3_cold_burst":[cold_run(candidate,i) for i in range(5)],
 "legacy_warm":warm(old,("warm",1)),
 "phase3_warm":warm(candidate,("warm",1)),
 "phase3_stats":new.stats(),
 "limits":"In-process cache microbenchmark only. No live SEC HTTP, cloud latency, throughput or cross-instance data."
}
print(json.dumps(out,indent=2))
