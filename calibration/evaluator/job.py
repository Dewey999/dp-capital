import os
from datetime import datetime
from google.api_core.exceptions import PreconditionFailed
from google.cloud import storage
from continuous import baseline, run_cycle
from research_queue import score_batch
from scoring import NY
from store import generation, load, write, once
from worker import alpaca


def main():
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
    finally:write(bucket,key,None,lease_gen)


if __name__=="__main__":main()
