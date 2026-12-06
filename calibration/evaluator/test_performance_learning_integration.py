"""Integration fixtures: no cloud or live observations."""
import os
import unittest
from datetime import date, datetime, timedelta
from unittest.mock import patch
from continuous import run_cycle, reserve, universe
from scoring import NY
from store import load, write
from test_continuous import Bucket


class PerformanceLearningIntegration(unittest.TestCase):
    def test_shadow_preserves_frozen_plan_and_active_pointer(self):
        live, backup = Bucket(), Bucket()
        now = datetime(2027, 1, 5, 6, tzinfo=NY)
        root = "cycles/legacy-distance-v1/"
        day = "2027-01-04"
        symbols = [s for i in range(100) if not reserve(s := f"S{i}")][:30]
        reserved = [s for i in range(100) if reserve(s := f"R{i}")][:10]
        panel = {"development": symbols, "reserved": reserved}
        dates = [(date(2027,1,1)+timedelta(days=i)).isoformat() for i in range(15)]
        calendar = [{"date":d,"open":"09:30"} for d in dates]
        neighbors = [{"id":"candidate"}]
        with patch.dict(os.environ, {"PERFORMANCE_LEARNING_MODE":"shadow"}), patch("continuous.fetch",return_value=calendar), patch("continuous.universe",return_value=panel) as sample, patch("continuous.replay",return_value=neighbors), patch("continuous.forecast",return_value={}), patch("continuous.read_performance_focus",return_value=[{"ticker":s} for s in symbols[:3]]):
            run_cycle(live,backup,None,now,"2099-01-01",clock=lambda:now)
            plan=load(live,root+"plan.json")
            self.assertNotIn("performanceFocus",plan)
            self.assertEqual(plan["universe"],panel)
            self.assertEqual(len(sample.call_args.args),3)
            report=load(live,"reports/performance-learning-v1/legacy-distance-v1/latest.json")
            self.assertFalse(report["releaseEligible"])
            self.assertIsNone(report["candidate"])
            run_cycle(live,backup,None,now,"2099-01-01",clock=lambda:now)
            self.assertEqual(load(live,root+"plan.json"),plan)
            self.assertIsNone(load(live,root+"current.json"))
            self.assertIsNone(load(live,"engine/state.json"))

    def test_guidance_does_not_change_reserved_population(self):
        assets=[{"symbol":f"S{i}","tradable":True,"exchange":"NASDAQ"} for i in range(400)]
        with patch("continuous.fetch",return_value=assets):
            original=universe(None,"2027-01-04")
            focus=[s for s in (a["symbol"] for a in assets) if not reserve(s)][-6:]
            guided=universe(None,"2027-01-04",[],focus)
            self.assertEqual(original["reserved"],guided["reserved"])
            self.assertEqual(len(guided["development"]),48)
            self.assertTrue(set(focus).issubset(guided["development"]))
            self.assertEqual(universe(None,"2027-01-04",[],focus[:2]),original)
