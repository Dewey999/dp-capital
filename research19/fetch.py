import json,time,urllib.request,pathlib
symbols="SPY QQQ TSLA SPCX NVDA GOOGL PLTR SOFI COIN HOOD AAPL AMZN META ANT AMD MSFT NFLX MSTR MU".split()
def fetch(url,path):
    p=pathlib.Path(path)
    if not p.exists():
        time.sleep(.55)
        req=urllib.request.Request(url,headers={'User-Agent':'DP Capital Research github.com/Dewey999/dp-capital'})
        with urllib.request.urlopen(req,timeout=35) as r:
            data=r.read()
            json.loads(data)
            p.write_bytes(data)
    return json.loads(p.read_bytes())
if __name__=='__main__':
    mapping=fetch('https://www.sec.gov/files/company_tickers.json','tickers.json')
    funds=fetch("https://www.sec.gov/files/company_tickers_mf.json","funds.json")
    assert any(row[0]==1067839 and row[-1]=="QQQ" for row in funds["data"])
    fetch("https://data.sec.gov/submissions/CIK0001067839.json","QQQsubmissions.json")
    for s in symbols:
        for v in mapping.values():
            if v['ticker']!=s: continue
            for key in ['submissions','api/xbrl/companyfacts']:
                if s=="SPY" and key!="submissions":continue
                try: fetch(f"https://data.sec.gov/{key}/CIK{v['cik_str']:010}.json",s+key.split('/')[-1]+'.json')
                except Exception as e: print(s,key,e)
