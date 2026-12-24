import json,time,urllib.request,pathlib
from fetch import symbols,fetch
for s in ['HOOD','MSTR','COIN']+[s for s in symbols if s not in ('HOOD','MSTR','COIN','SPY','QQQ')]:
    p=pathlib.Path(s+'submissions.json')
    if not p.exists():continue
    b=json.loads(p.read_bytes())
    r=b['filings']['recent']
    if s in ('GOOGL','META'):
        older=b['filings']['files'][0]['name']
        historic=fetch('https://data.sec.gov/submissions/'+older,s+'older.json')
        for key in ('form','accessionNumber','primaryDocument'):
            r[key].extend(historic[key])
    counts={"10-Q":0,"10-K":0}
    for form,acc,doc in zip(r['form'],r['accessionNumber'],r['primaryDocument']):
        if form not in ('10-Q','10-K','10-Q/A','10-K/A'):continue
        form=form.split('/')[0]
        counts[form]+=1
        if counts[form] > (8 if form=="10-Q" else 6):continue
        url=f"https://www.sec.gov/Archives/edgar/data/{int(b['cik'])}/{acc.replace('-','')}/{doc}"
        dest=pathlib.Path(acc+'.htm')
        if not dest.exists():
            time.sleep(1)
            try:
                with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'DP Capital Research github.com/Dewey999/dp-capital'}),timeout=20) as response:dest.write_bytes(response.read())
            except Exception as e:print(s,e)
