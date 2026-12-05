"""Bounded idempotent import and observational scoring. Never an input to reserved validation."""
from collections import defaultdict, Counter
from datetime import date,timedelta
from hashlib import sha256
from scoring import VERSION, WINDOW, market_day, score_run
from worker import completed_window, fetch, prices
from store import archive, erase, generation, load, mirror, write

def score_batch(bucket,backup,api,now,limit=96):
    cursor_key="config/research-queue-cursor.json"
    cursor,gen=generation(bucket,cursor_key)
    iterator=bucket.list_blobs(prefix="research-pending/",page_token=cursor or None,page_size=limit)
    page=iter(iterator.pages)
    items=next(page,None)
    files=list(items) if items is not None else []
    token=iterator.next_page_token
    pending=[];changes=defaultdict(dict)
    observed=set(load(bucket,"config/study-symbols.json",[]))
    def count(key,r,state):
        group=sha256(key.encode()).hexdigest()[:2]
        changes[group][key]=[r.get("origin","automatic"),state]
    finished=[]
    for marker in files:
        key=marker.name.removeprefix("research-pending/")
        r=load(bucket,"observations/"+key)
        if not r:raise RuntimeError("Missing queued observation")
        observed.add(r["ticker"])
        mirror(backup,"observations/"+key,r)
        target="scores/"+VERSION+"/"+key
        existing=load(bucket,target)
        if existing is not None:
            mirror(backup,target,existing)
            count(key,r,"excluded" if "excluded" in existing else "evaluated")
            finished.append(marker.name);continue
        count(key,r,"awaiting")
        study={**r}
        if r.get("origin")=="historical":study["receivedAt"]=r["reportAt"]
        pending.append((key,r,study,target))
    if pending:
        start=min(market_day(r["receivedAt"]) for _,_,r,_ in pending)
        start=(date.fromisoformat(start)-timedelta(days=45)).isoformat()
        dates=fetch(api,"https://paper-api.alpaca.markets/v2/calendar",{"start":start,"end":(now.date()-timedelta(days=1)).isoformat()})
        sessions=sorted(c["date"] for c in dates)
        groups=defaultdict(list)
        for key,orig,r,target in pending:
            window=completed_window(r,sessions)
            if window:groups[r["ticker"],r["feed"],window[0][:7]].append((key,orig,r,target,window))
        for (symbol,feed,_),batch in groups.items():
            start=min(w[0] for *_,w in batch);end=max(w[-1] for *_,w in batch)
            raw,split=(prices(api,symbol,feed,start,end,a) for a in ("raw","split"))
            for key,orig,r,target,w in batch:
                if any(d not in raw or d not in split for d in w):
                    if (now.date()-date.fromisoformat(w[-1])).days<7:continue
                    value={"excluded":"incomplete market data"}
                else:
                    ratios=[split[d]["c"]/raw[d]["c"] for d in w]
                    if max(ratios)/min(ratios)>1.002:value={"excluded":"split within study window"}
                    else:
                        if r["atr"] is None:
                            rows=[raw[d] for d in w[:15]]
                            r={**r,"atr":sum(max(b["h"]-b["l"],abs(b["h"]-a["c"]),abs(b["l"]-a["c"])) for a,b in zip(rows,rows[1:]))/14}
                        value=score_run(r,[raw[d] for d in w[-(WINDOW+1):]]) if r["atr"]>0 else {"excluded":"zero price range"}
                value=archive(bucket,backup,target,{**value,"origin":orig.get("origin","automatic")})
                count(key,orig,"excluded" if "excluded" in value else "evaluated")
                finished.append("research-pending/"+key)
    totals=load(bucket,"config/research-counts.json",{})
    for group,updates in changes.items():
        path="research-counts/"+group+".json"
        rows,g=generation(bucket,path);rows=rows or {};rows.update(updates)
        write(bucket,path,rows,g)
        counts=Counter(label for pair in rows.values() for label in pair)
        totals[group]=dict(counts)
    write(bucket,"config/research-counts.json",totals)
    if files:write(bucket,"config/study-symbols.json",sorted(observed))
    combined=Counter()
    for counts in totals.values():combined.update(counts)
    write(bucket,"owner/research.json",{**dict(combined),"total":combined["automatic"]+combined["historical"],
           "evaluatedAt":now.isoformat(),"backlogScanComplete":not token})
    for key in finished:erase(bucket,key)
    write(bucket,cursor_key,token,gen)
