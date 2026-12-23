"""Synthetic offline timing: fake atomic store, one mock HTTP, no RTDB/SEC."""
import json,statistics,time
from sec_rtdb_gate import DurableGate,RtdbLeaseStore
from test_sec_rtdb_gate import FakeDatabase,FakeRef,EPOCH,idle
results=[]
for gap in (.25,.5):
    db=FakeDatabase(idle());ref=FakeRef(db)
    g=DurableGate(RtdbLeaseStore(ref,EPOCH),quiet_seconds=gap)
    starts=[];latencies=[]
    for _ in range(6):
        before=time.perf_counter()
        def fake_http():
            starts.append(time.perf_counter());time.sleep(.05);return b"fixture"
        assert g.run(fake_http)==b"fixture"
        latencies.append((time.perf_counter()-before)*1000)
    results.append({"gap_seconds":gap,"mock_http_ms":50,"operations":6,
                    "total_ms":sum(latencies),"p50_ms":statistics.median(latencies),
                    "min_actual_start_gap_ms":1000*min(b-a for a,b in zip(starts,starts[1:])),
                    "fake_store_commits":db.commits})
print(json.dumps({"results":results,"limitation":"Pure local fake-store plus mock HTTP delay, no real RTDB/SEC/network/hosting cost or timing."},indent=2))
