import unittest
from unittest.mock import Mock, patch
from datetime import datetime, timezone

from scoring import score_level, summarize
from worker import run_job, completed_window


def bar(day,low,high,close):
    return {"day":day,"l":low,"h":high,"c":close}


class ScoringTests(unittest.TestCase):
    zone = {"low":100,"high":100,"side":"support"}
    def test_outcomes(self):
        for row,expected in [((99.99,101,100.8),"bounce"), ((99,100.1,99.3),"break"),
                             ((99.2,101,100.2),"ambiguous"), ((98,99,98.8),"gap_break"),
                             ((101,102,101.8),"untested"), ((100,100.2,100.1),"unresolved")]:
            with self.subTest(expected=expected):
                bars=[bar("reference",101,102,101.5)]+[bar(str(i),*row) for i in range(7)]
                self.assertEqual(score_level(self.zone,1,bars)[0],expected)
                mirrored=[bar(b["day"],200-b["h"],200-b["l"],200-b["c"]) for b in bars]
                self.assertEqual(score_level({**self.zone,"side":"resistance"},1,mirrored)[0],expected)
    def test_five_reports_one_encounter(self):
        from hashlib import sha256
        ticker=next(t for t in ("AAPL","NVDA","SPY","AMD","META") if int(sha256(t.encode()).hexdigest()[:8],16)%5)
        row={"day":"2026-01-01","end":"2026-01-12","receivedAt":1,"atr":1,"ticker":ticker,
             "levels":[{"model":m,"side":"support","tier":"Immediate","event":"2026-01-06",
                        "center":100,"result":"bounce"} for m in ("baseline","research","challenger")]}
        result=summarize([row]*5,"2026-06-01")["development"]
        self.assertEqual(result["uniqueEncounters"],1)
        self.assertEqual(result["baseline"]["outcomes"],{"bounce":1})
        self.assertEqual(summarize([row],"2026-01-07")["development"]["uniqueEncounters"],0)
    def test_receipt_day_and_unfinished_windows_excluded(self):
        stamp=int(datetime(2026,1,6,18,tzinfo=timezone.utc).timestamp()*1000)
        r={"receivedAt":stamp,"atr":1}
        days=["2026-01-"+str(i).zfill(2) for i in range(1,14)]
        self.assertIsNone(completed_window(r,days[:-1]))
        self.assertEqual(completed_window(r,days),days[5:])
    def test_empty_job_does_not_request_market_data(self):
        bucket=Mock()
        bucket.list_blobs.return_value=[]
        with patch("worker.storage.Client") as client, patch.dict("os.environ",{"HOLDOUT_START":"2027-01-01","STUDY_BUCKET":"test"}), patch("worker.alpaca") as market:
            client.return_value.bucket.return_value=bucket
            run_job()
            market.assert_not_called()
            self.assertEqual(bucket.blob.return_value.upload_from_string.call_count,2)

    def test_worker_from_observations_to_deduplicated_report(self):
        import json
        from hashlib import sha256
        ticker=next(t for t in ("AAPL","NVDA","SPY") if int(sha256(t.encode()).hexdigest()[:8],16)%5)
        stamp=int(datetime(2024,1,8,18,tzinfo=timezone.utc).timestamp()*1000)
        z={"side":"support","low":100,"high":100,"tier":"Immediate"}
        r={"ticker":ticker,"feed":"iex","receivedAt":stamp,"atr":1,"ranked":[z],"research":[z],
           "alternative":[z],"nearby":[z]}
        inputs=[Mock(),Mock()]
        for i,blob in enumerate(inputs):
            blob.name="observations/2024-01-08/"+str(i)+".json"
            blob.download_as_bytes.return_value=json.dumps(r).encode()
        days=["2024-01-"+str(d).zfill(2) for d in [8,9,10,11,12,16,17,18]]
        prices={d:bar(d,101,102,101.5) for d in days}
        prices[days[1]]=bar(days[1],100,101,101)
        outputs={}
        def target(name):
            blob=Mock()
            blob.upload_from_string.side_effect=lambda value,**kwargs:outputs.update({name:json.loads(value)})
            return blob
        bucket=Mock()
        bucket.list_blobs.side_effect=lambda prefix:inputs if prefix=="observations/" else []
        bucket.blob.side_effect=target
        with patch("worker.storage.Client") as client, patch.dict("os.environ",{"HOLDOUT_START":"2025-01-01","STUDY_BUCKET":"test"}), patch("worker.alpaca"), patch("worker.fetch",return_value=[{"date":d} for d in days]), patch("worker.prices",return_value=prices) as provider:
            client.return_value.bucket.return_value=bucket
            run_job()
            self.assertEqual(provider.call_count,2)
        summary=next(v for k,v in outputs.items() if k.startswith("reports/"))
        self.assertEqual(summary["scoredRuns"],2)
        group=summary["cohorts"]["development"]
        self.assertEqual(group["uniqueEncounters"],1)
        self.assertEqual(group["researchMatchOutcomes"]["immediate"]["bounce"],1)
