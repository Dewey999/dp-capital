"""Find the original study, SPY panel and archived 12,101-observation fit without credentials."""
import json,sys
from pathlib import Path
def locate(home):
    studies=sorted(home.glob('dp-predictive-study.*'),key=lambda p:p.stat().st_mtime,reverse=True)
    needed=['stress-history.json','stress-reference.json','stress-actions.json','stress-metrics.jsonl']
    for root in studies:
        if not all((root/name).is_file() for name in needed):continue
        weights=[];market=[]
        for path in sorted(root.glob('*.json')):
            if path.stat().st_size>100_000_000:continue
            try:
                with path.open() as f:
                    first=f.read(1024).lstrip()
                    if not first.startswith(('[','{')):continue
                    if first[0]=='{' and path.stat().st_size>4_000_000:continue
                    f.seek(0);data=json.load(f)
            except (ValueError,OSError):continue
            if isinstance(data,dict) and data.get('unique_positive_training_origins')==12101 and 'quantile_context' in data.get('parameters',{}):
                weights.append(path)
            if isinstance(data,list):
                for item in data:
                    if isinstance(item,dict) and item.get('ticker')=='SPY' and item.get('bars'):
                        dates=[b['date'] for b in item['bars']]
                        if min(dates)<='2025-03-01' and max(dates)>='2026-12-10' and len(set(dates))==len(dates):
                            market.append((path.name=='history.json',len(dates),path))
        if weights and market:
            files=sorted(weights,key=lambda p:p.name!='quantile-report.json')
            assert all(json.load(open(p))['parameters']['quantile_context']==json.load(open(files[0]))['parameters']['quantile_context'] for p in files),'Conflicting archived fits'
            return root,max(market)[2],files[0]
    raise SystemExit('No intact original study found. Need stress-history.json, stress-reference.json, stress-actions.json, stress-metrics.jsonl, SPY history and the original quantile report in one dp-predictive-study.* directory.')
if __name__=='__main__':print(*locate(Path.home()),sep='\n')
