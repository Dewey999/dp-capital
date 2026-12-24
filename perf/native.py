"""Optional local DuckDB control. python -m pip install duckdb==1.4.3"""
from time import perf_counter_ns as now
from statistics import median
start=now()
import duckdb
assert duckdb.__version__=='1.4.3'
db=duckdb.connect(':memory:',config={'threads':1,'enable_external_access':False})
db.execute('create table prices as select i+10000 as volume from range(750) t(i)')
print('import and setup ms',(now()-start)/1e6)
samples=[]
for _ in range(120):
    t=now()
    value=db.execute('select sum(volume) from prices').fetchone()[0]
    samples.append((now()-t)/1e6)
    assert value==7780875
print('sum ms median p95 p99',median(samples),sorted(samples)[113],sorted(samples)[118])
db.close()
