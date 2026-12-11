import os
from datetime import datetime
from google.api_core.exceptions import PreconditionFailed
from google.cloud import storage
from continuous import baseline, run_cycle
from research_queue import score_batch
from scoring import NY
from store import generation, load, write, once
from worker import alpaca
from time import monotonic


def main():
    started=monotonic()
    name=os.environ["STUDY_BUCKET"];client=storage.Client()
    bucket=client.bucket(name);backup=client.bucket(name+"-recovery")
    now=datetime.now(NY)
    key="config/evaluation-lease.json"
    current,gen=generation(bucket,key)
    if current and current["until"]>now.timestamp():return
    # Lease outlasts the one-hour Cloud Run deadline. A killed worker can resume on the next run.
    try:write(bucket,key,{"until":now.timestamp()+5400},gen)
    except PreconditionFailed:return
    _,lease_gen=generation(bucket,key)
    try:
        with alpaca() as api:
            try:run_cycle(bucket,backup,api,now,os.environ["HOLDOUT_START"])
            finally:score_batch(bucket,backup,api,now)
        revision,_=baseline(bucket)
        keys=["cycles/"+revision+"/current.json","cycles/"+revision+"/status.json","config/holdout-start"]
        # Keep a dated, committed recovery checkpoint of mutable study pointers. The actual
        # holdout marker is plain text and is in the verified initial snapshot.
        pointers={k:load(bucket,k) for k in keys[:-1]}
        once(backup,"runtime/"+now.isoformat()+".json",{"revision":revision,"pointers":pointers})
        # Run only after all existing responsibilities complete; leave deadline headroom.
        if monotonic()-started<2700:
            try:
                from performance import run_performance
                with alpaca() as api:run_performance(bucket,api,now)
            except Exception as error:
                print("Independent performance evaluation deferred:",type(error).__name__,flush=True)
        # Independent evidence v2 runs only with deadline headroom, after the
        # original optimizer, research queue and performance responsibilities.
        if monotonic()-started<2100:
            try:
                from evidence_v2 import run_evidence
                with alpaca() as api:run_evidence(bucket,backup,api,now)
            except Exception as error:
                print("Independent evidence v2 deferred:",type(error).__name__,flush=True)
    finally:write(bucket,key,None,lease_gen)


if __name__=="__main__":main()
