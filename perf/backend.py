"""Isolated cache experiment. Never edits provider sources or sends requests."""
import difflib, json, statistics, time, types, threading
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
lab=Path(__file__).resolve().parent
path=lab.parent/'integrations/fundamental/sec_reliability.py'
base=path.read_text()
def replace(s,a,b):
    assert s.count(a)==1
    return s.replace(a,b)
new=replace(base,'        self._size=0','        self._size=0\n        self._next_expiry=math.inf')
new=replace(new,'''                for k,(expires,_) in list(self._lru.items()):
                    if expires<=now:self._delete(k)''','''                # A conservative lower bound skips scans when nothing can
                # have expired. Invalidations may cause one early scan.
                if now>=self._next_expiry:
                    self._next_expiry=math.inf
                    for k,(expires,_) in list(self._lru.items()):
                        if expires<=now:self._delete(k)
                        else:self._next_expiry=min(self._next_expiry,expires)''')
new=replace(new,'self._lru[key]=(time.monotonic()+ttl,payload);self._size+=len(payload)','''expires=time.monotonic()+ttl
                        self._next_expiry=min(self._next_expiry,expires)
                        self._lru[key]=(expires,payload);self._size+=len(payload)''')
(lab/'cache.patch').write_text(''.join(difflib.unified_diff(base.splitlines(True),new.splitlines(True),'a/sec_reliability.py','b/sec_reliability.py',n=0)))
def distribution(v):
    v.sort()
    return [statistics.median(v),v[int(.95*len(v))],v[int(.99*len(v))]]
for name,src in [('original',base),('candidate',new)]:
    m=types.ModuleType('cache')
    exec(compile(src,str(path),'exec'),m.__dict__)
    c=m.SingleFlight()
    with patch.object(m.time,'monotonic',return_value=1) as clock:
        c.get('a',10,lambda:[1]);c.get('b',5,lambda:[2])
        c.get('a',10,lambda:None).append(3)
        clock.return_value=6
        assert c.get('b',1,lambda:[4])==[4] and c.peek('a')==[1]
        c.invalidate('a')
        assert c.peek('a') is None
        clock.return_value=7
        assert c.get('b',1,lambda:[5])==[5]
    calls=[]
    def leader():
        calls.append(1);time.sleep(.05);return [5]
    with ThreadPoolExecutor(12) as pool:
        values=list(pool.map(lambda _:c.get('same',60,leader),range(60)))
        assert len(calls)==1 and values==[[5]]*60 and len(set(map(id,values)))==60
    for size in [64,32768]:
        c=m.SingleFlight()
        for k in range(128):c.get(k,120,lambda:{'payload':'a'*size})
        times=[]
        for k in range(5000):
            t=time.perf_counter_ns()
            result=c.get(k%128,120,lambda:None)
            times.append((time.perf_counter_ns()-t)/1000)
            assert len(result['payload'])==size
        print(name,size,'hit us p50 p95 p99',distribution(times))
