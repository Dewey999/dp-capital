"""Daily Cloud Run job. Private versioned outputs; no live-engine write path."""
import json
import math
import os
from bisect import bisect_right
from collections import defaultdict
from datetime import date, datetime, timedelta
from itertools import groupby

import requests
from google.api_core.exceptions import PreconditionFailed
from google.cloud import storage
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from scoring import NY, VERSION, WINDOW, market_day, score_run, summarize


def save_once(blob, data):
    try:
        blob.upload_from_string(json.dumps(data,allow_nan=False), content_type="application/json",
                                if_generation_match=0)
    except PreconditionFailed:
        pass


def alpaca():
    session = requests.Session()
    session.headers.update({"APCA-API-KEY-ID":os.environ["ALPACA_KEY_ID"],
                            "APCA-API-SECRET-KEY":os.environ["ALPACA_SECRET_KEY"]})
    session.mount("https://", HTTPAdapter(max_retries=Retry(total=4, backoff_factor=1,
                  status_forcelist=(429,500,502,503,504))))
    return session


def fetch(session, url, params):
    result = session.get(url, params=params, timeout=30)
    result.raise_for_status()
    return result.json()


def prices(session, ticker, feed, start, end, adjustment):
    params = {"symbols":ticker,"feed":feed,"timeframe":"1Day","adjustment":adjustment,
              "start":start,"end":end+"T23:59:59Z","limit":10000,"asof":"-"}
    rows = {}
    while True:
        page = fetch(session, "https://data.alpaca.markets/v2/stocks/bars", params)
        for b in page["bars"].get(ticker, []):
            day = datetime.fromisoformat(b["t"].replace("Z","+00:00")).astimezone(NY).date().isoformat()
            vals = [b[k] for k in ("o","h","l","c")]
            if all(math.isfinite(v) and v>0 for v in vals) and b["l"]<=min(b["o"],b["c"])<=max(b["o"],b["c"])<=b["h"]:
                rows[day] = {**b,"day":day}
        token = page.get("next_page_token")
        if not token:
            return rows
        params["page_token"] = token


def completed_window(run, sessions):
    i = bisect_right(sessions, market_day(run["receivedAt"]))
    if i<1 or len(sessions)-i<WINDOW:
        return None
    if run["atr"] is None:
        # Reconstruct only a normalization scale using sessions closed before capture.
        j = bisect_right(sessions, market_day(run["capturedAt"]))
        if j and sessions[j-1]==market_day(run["capturedAt"]):
            j -= 1
        if j<15:
            return None
        return sessions[j-15:i+WINDOW]
    return sessions[i-1:i+WINDOW]


def run_job():
    cutoff = date.fromisoformat(os.environ["HOLDOUT_START"]).isoformat()
    bucket = storage.Client().bucket(os.environ["STUDY_BUCKET"])
    prefix = "scores/"+VERSION+"/"
    records, done = [], set()
    for blob in bucket.list_blobs(prefix=prefix):
        scored = json.loads(blob.download_as_bytes())
        done.add(blob.name[len(prefix):])
        if "levels" in scored:
            records.append(scored)
    received = 0
    excluded = len(done)-len(records)
    pending = defaultdict(list)
    for blob in bucket.list_blobs(prefix="observations/"):
        received += 1
        key = blob.name.removeprefix("observations/")
        if key not in done:
            item = json.loads(blob.download_as_bytes())
            pending[item["ticker"],item["feed"]].append((key,item))
    today = datetime.now(NY).date()
    if pending:
        api = alpaca()
        earliest = min(market_day(r["receivedAt"]) for items in pending.values() for _,r in items)
        calendar = fetch(api, "https://paper-api.alpaca.markets/v2/calendar",
                         {"start":(date.fromisoformat(earliest)-timedelta(days=40)).isoformat(),
                          "end":(today-timedelta(days=1)).isoformat()})
        sessions = sorted({c["date"] for c in calendar})
    failures = 0
    for (ticker,feed),items in pending.items():
        ready = [(key,r,w) for key,r in items if (w:=completed_window(r,sessions))]
        # Share requests across users. Month-sized batches also bound long catch-up runs.
        for _, batch in groupby(sorted(ready,key=lambda x:x[2][0]), key=lambda x:x[2][0][:7]):
            batch = list(batch)
            start,end = min(w[0] for _,_,w in batch),max(w[-1] for _,_,w in batch)
            try:
                raw,adjusted = (prices(api,ticker,feed,start,end,a) for a in ("raw","split"))
            except requests.RequestException:
                failures += 1
                continue
            for key,r,window in batch:
                if any(d not in raw or d not in adjusted for d in window):
                    # Allow a feed correction for a week before recording an exclusion.
                    if (today-date.fromisoformat(window[-1])).days<7:
                        continue
                    scored = {"excluded":"incomplete market data"}
                else:
                    ratios = [adjusted[d]["c"]/raw[d]["c"] for d in window]
                    if max(ratios)/min(ratios)>1.002:
                        scored = {"excluded":"split within study window"}
                    else:
                        if r["atr"] is None:
                            prior = [raw[d] for d in window[:15]]
                            ranges = [max(b["h"]-b["l"], abs(b["h"]-a["c"]), abs(b["l"]-a["c"]))
                                      for a,b in zip(prior,prior[1:])]
                            r = {**r,"atr":sum(ranges)/len(ranges)}
                        if r["atr"]<=0:
                            excluded += 1
                            save_once(bucket.blob(prefix+key),{"excluded":"zero price range"})
                            continue
                        scored = score_run(r,[raw[d] for d in window[-(WINDOW+1):]])
                        records.append(scored)
                excluded += int("excluded" in scored)
                save_once(bucket.blob(prefix+key),scored)
    summary = {"version":VERSION,"holdoutStart":cutoff,"scoredRuns":len(records),
               "received":received,"excluded":excluded,"awaiting":received-excluded-len(records),
               "tickers":len({r["ticker"] for r in records}),"evaluatedAt":datetime.now(NY).isoformat(),
               "cohorts":summarize(records,cutoff),"failedPriceBatches":failures}
    # Dated reports are private and never consumed by the dashboard.
    bucket.blob("reports/"+VERSION+"/"+today.isoformat()+".json").upload_from_string(
        json.dumps(summary,allow_nan=False),content_type="application/json")
    if not failures:
        bucket.blob("owner/latest.json").upload_from_string(json.dumps(summary,allow_nan=False),
                                                          content_type="application/json")
    if failures:
        raise RuntimeError("Market data batches failed; rerun to complete the report")


if __name__ == "__main__":
    run_job()
