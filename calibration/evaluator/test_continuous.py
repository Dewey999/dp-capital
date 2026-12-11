"""Deterministic software fixtures, never production observations or evidence."""
import copy
import json
import math
import sys
import unittest
from datetime import date, datetime, timedelta
from pathlib import Path
import importlib.util
from unittest.mock import patch
from google.api_core.exceptions import PreconditionFailed
from continuous import forecast, outcomes, replay, run_cycle
from scoring import NY
from store import archive, load, write
from research_queue import score_batch
from validation import digest, evaluate, result, scored, select, SIDES, TRIAL

def panel(base,candidate):
    def levels(closer):
        values={}
        for side,level in (("support",100 if closer else 94),("resistance",110 if closer else 116)):
            z={"side":side,"low":level,"high":level,"kind":"confirmed","type":"role-reversal"}
            values[side]={"immediate":z,"major":None}
        return values
    return {"atr":1,"regime":"up","volatility":"normal","predictions":{base:levels(False),candidate:levels(True)}}

def bars(days):
    prices=[(104,106,105),(100,101,100.9),(104,106,105),(109,110,109.1)]+[(104,106,105)]*4
    return [{"day":d,"l":l,"h":h,"o":c,"c":c,"v":1000} for d,(l,h,c) in zip(days,prices)]

def closed(base,candidate):
    rows=[]
    for block in range(18):
        days=[(date(2027,1,1)+timedelta(days=8*block+i)).isoformat() for i in range(8)]
        for s in range(30):
            p=panel(base,candidate["id"]);p.update(regime=["up","down"][s%2],volatility=["normal","high"][s%2])
            rows.append(scored("S"+str(s),days[0],block,p,bars(days)))
    return rows

class Blob:
    def __init__(self,bucket,key):self.bucket=bucket;self.name=key
    @property
    def generation(self):return self.bucket.data[self.name][0]
    @property
    def crc32c(self):return digest(self.bucket.data[self.name][1].decode())[:8]
    @property
    def size(self):return len(self.bucket.data[self.name][1])
    def download_as_bytes(self,**kw):return self.bucket.data[self.name][1]
    def upload_from_string(self,payload,if_generation_match=None,**kw):
        old=self.bucket.data.get(self.name,(0,None))[0]
        if if_generation_match not in (None,old):raise PreconditionFailed("conflict")
        self.bucket.data[self.name]=(old+1,payload)
    def delete(self):self.bucket.data.pop(self.name,None)

class Bucket:
    def __init__(self):self.data={}
    def get_blob(self,key):return self.blob(key) if key in self.data else None
    def blob(self,key):return Blob(self,key)

    def list_blobs(self,prefix="",page_token=None,page_size=None):
        files=[self.blob(k) for k in sorted(self.data) if k.startswith(prefix)]
        if not page_size:return files
        class Listing:
            next_page_token=None
            pages=iter([files[:page_size]])
        return Listing()
    def copy_blob(self,obj,destination,key,**kw):
        destination.blob(key).upload_from_string(obj.download_as_bytes(),if_generation_match=kw.get("if_generation_match"))
        return destination.blob(key)

class ContinuousTests(unittest.TestCase):
    def test_historical_queue_recovery_and_interruption(self):
        live,backup=Bucket(),Bucket()
        now=datetime(2027,3,1,6,tzinfo=NY);ts=int(datetime(2026,12,18,18,tzinfo=NY).timestamp()*1000)
        dates=[(date(2026,11,1)+timedelta(days=i)).isoformat() for i in range(100) if (date(2026,11,1)+timedelta(days=i)).weekday()<5]
        receipt={"origin":"historical","ticker":"TEST","feed":"iex","receivedAt":int(now.timestamp()*1000),
                 "reportAt":ts,"capturedAt":ts,"atr":None,"ranked":[],"alternative":[],"nearby":[],
                 "research":[{"side":"support","tier":"Immediate","low":100,"high":100}]}
        key="runs/example.json";write(live,"observations/"+key,receipt);write(live,"research-pending/"+key,{"key":key})
        rows={d:{"day":d,"l":99,"h":101,"c":100,"o":100,"v":10} for d in dates}
        with patch("research_queue.fetch",return_value=[{"date":d} for d in dates]),patch("research_queue.prices",side_effect=RuntimeError("provider unavailable")):
            with self.assertRaises(RuntimeError):score_batch(live,backup,None,now)
        self.assertTrue(load(live,"research-pending/"+key))
        with patch("research_queue.fetch",return_value=[{"date":d} for d in dates]),patch("research_queue.prices",return_value=rows) as provider:
            score_batch(live,backup,None,now)
            write(live,"research-pending/"+key,{"key":key});score_batch(live,backup,None,now)
            self.assertEqual(provider.call_count,2)
        self.assertEqual(load(live,"owner/research.json")["total"],1)
        score=load(live,"scores/daily-v1/"+key)
        self.assertEqual(score["day"],"2026-12-18");self.assertEqual(score["levels"][0]["model"],"researchOnly")
        self.assertEqual(score,load(backup,"scores/daily-v1/"+key))
        state={"revision":"approved","policy":{"id":"tested"}}
        archive(live,backup,"engine/history/approved.json",state);write(backup,"committed/state.json",state)
        sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
        from recovery import recover_missing
        lost=Bucket();recover_missing(lost,backup)
        self.assertEqual(load(lost,"engine/state.json"),state)
        self.assertEqual(load(lost,"observations/"+key),receipt)
        self.assertEqual(load(lost,"scores/daily-v1/"+key),score)
        write(lost,"engine/state.json",{"revision":"other"})
        with self.assertRaises(RuntimeError):recover_missing(lost,backup)
        self.assertEqual(load(lost,"engine/state.json")["revision"],"other")

    def test_actual_market_replay_contract(self):
        day=date(2027,2,1)
        dates=[day-timedelta(days=i) for i in range(180,-1,-1) if (day-timedelta(days=i)).weekday()<5]
        data={}
        for i,d in enumerate(dates):
            c=100+4*math.sin(i/6)
            data[d.isoformat()]={"day":d.isoformat(),"o":c,"h":c+1,"l":c-1,"c":c,"v":10000}
        neighbors=replay({"neighbors":"distance-v1"})
        with patch("continuous.market",return_value={"TEST":data}):
            prediction=forecast(None,["TEST"],day.isoformat(),["distance-v1",*neighbors],[])
        p=prediction["TEST"];self.assertEqual(len(p["predictions"]),len(neighbors)+1)
        self.assertGreater(p["atr"],0)
        self.assertTrue(p["predictions"]["distance-v1"]["support"]["immediate"])
        self.assertNotIn("research",p)
        days=[(day+timedelta(days=i)).isoformat() for i in range(8)]
        receipt={"forecasts":prediction,"block":1}
        prices={"TEST":{b["day"]:b for b in bars(days)}}
        with patch("continuous.market",return_value=prices):
            self.assertEqual(outcomes(None,receipt,days)["missing"],1)
            prices["TEST"][days[0]]=data[days[0]]
            self.assertEqual(len(outcomes(None,receipt,days)["rows"]),1)
        with patch("continuous.market",return_value={"TEST":{}}):
            self.assertEqual(outcomes(None,receipt,days)["missing"],1)
        with patch("continuous.market",side_effect=RuntimeError("provider unavailable")):
            with self.assertRaises(RuntimeError):outcomes(None,receipt,days)

    def test_three_decisions_and_integrity(self):
        base="distance-v1";c=replay({"neighbors":base})[0]
        rows=closed(base,c)
        self.assertEqual(select(rows,base,[c]),c)
        verdict=lambda group:evaluate(group,base,c,126,0,1,True)
        self.assertEqual(verdict(rows)["status"],"Ready for Approval")
        self.assertEqual(verdict(rows[:10])["status"],"Keep Collecting")
        self.assertEqual(verdict(rows+[rows[0]])["status"],"Validation Failed")
        self.assertEqual(evaluate(rows,base,c,126,1,1,True)["status"],"Validation Failed")
        bad=copy.deepcopy(rows)
        for r in bad:r["models"][base],r["models"][c["id"]]=r["models"][c["id"]],r["models"][base]
        self.assertEqual(verdict(bad)["status"],"Validation Failed")
        self.assertEqual(evaluate(rows,base,c,126,0,1,False)["status"],"Keep Collecting")

    def test_fixed_endpoint_retry_and_fresh_baselines(self):
        live,backup=Bucket(),Bucket()
        from trial_budget import LEDGER, PROTOCOL
        archive(live,backup,LEDGER,{"protocol":PROTOCOL,"slots":{}})
        origin=date(2027,1,4)
        days=[(origin+timedelta(days=i)).isoformat() for i in range(400) if (origin+timedelta(days=i)).weekday()<5]
        population={"development":["D"+str(i) for i in range(30)],"reserved":["R"+str(i) for i in range(30)]}
        def calendar(api,url,params):
            return [{"date":d,"open":"09:30"} for d in days if params["start"]<=d<=params["end"]]
        def predictions(api,symbols,day,policies,sessions):
            ids=[p if isinstance(p,str) else p["id"] for p in policies]
            group={}
            for i,s in enumerate(symbols):
                p=panel(ids[0],ids[1])
                for other in ids[2:]:p["predictions"][other]=p["predictions"][ids[0]]
                p.update(regime=["up","down"][i%2],volatility=["normal","high"][i%2]);group[s]=p
            return group
        def prices(api,symbols,start,end,adj):
            window=[d for d in days if start<=d<=end]
            return {s:{b["day"]:b for b in bars(window)} for s in symbols}
        def tick(i):
            now=datetime.fromisoformat(days[i+1]+"T06:15").replace(tzinfo=NY)
            run_cycle(live,backup,None,now,days[0],clock=lambda:now)
        with patch("continuous.fetch",side_effect=calendar),patch("continuous.universe",return_value=population),patch("continuous.forecast",side_effect=predictions),patch("continuous.market",side_effect=prices):
            for i in range(0,169,7):tick(i)
            root="cycles/legacy-distance-v1/"
            status=load(live,root+"status.json")
            self.assertEqual(status["status"],"Ready for Approval")
            self.assertEqual(status,load(backup,root+status["attempt"]+"/verdict.json"))
            self.assertIsNone(load(live,"engine/state.json"))
            tick(169)
            self.assertEqual(status,load(live,root+"status.json"))
            # The owner mutation is exercised by the JS service suite. Its new revision starts a fresh trial.
            write(live,"engine/state.json",{"revision":"approved-2","policy":status["candidate"]})
            tick(170)
            plan=load(live,"cycles/approved-2/plan.json")
            self.assertEqual(plan["start"],days[170]);self.assertGreater(plan["start"],days[168])
            self.assertTrue(all(sum(p["params"][k]!=status["candidate"]["params"][k] for k in p["params"])==1 for p in plan["neighbors"]))

if __name__=="__main__" and len(sys.argv)>1:
    payload=json.load(sys.stdin); rows=closed(payload["base"],payload["candidate"])
    v=evaluate(rows,payload["base"],payload["candidate"],126,0,1,True)
    print(json.dumps({**v,"attempt":payload["attempt"],"baseline":payload["revision"],"evidenceHash":digest(rows)}))
elif __name__=="__main__":unittest.main()
