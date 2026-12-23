"""Independent offline review of fixed official Q4 exhibits; not runtime math."""
import argparse,hashlib,json,pathlib,zipfile,re
from decimal import Decimal
from q4_exhibit_validation import Tables
from compare_phase5 import ExpandedCapture
from validate_phase5_expanded import supplement

CASES={
 "AAPL":("AAPL.htm",0,"Total net sales","Net income","2026-09-26","September 26, 2026"),
 "V":("V/filings/0001403161-26-000126/q42026earningsrelease.htm",20,"Net revenue","Net income","2026-09-30","September 30"),
 "SBUX":("SBUX/filings/0000829224-26-000154/sbux-09272026xearningsrele.htm",4,"Total net revenues","Net earnings attributable to Starbucks","2026-09-27","Sep 27, 2026")}
def amount(tab,label):
    rows=[r for r in tab if r and r[0][0]==label]
    vals=[]
    for row in rows:
        # First amount column in reviewed quarter table after explicit row heading.
        for cell,_ in row[1:]:
            if re.fullmatch(r"-?[0-9][0-9,]*(?:\.[0-9]+)?",cell):
                vals.append(Decimal(cell.replace(",",""))*1_000_000);break
    if not vals or len(set(vals))!=1:raise ValueError("ambiguous table")
    return int(vals[0])
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--expanded",type=pathlib.Path,required=True);p.add_argument("--supplement",type=pathlib.Path,required=True);p.add_argument("--replay-dir",type=pathlib.Path,required=True);p.add_argument("--out",type=pathlib.Path,required=True);a=p.parse_args()
    cap=ExpandedCapture(a.expanded);sup=supplement(a.supplement)
    try:
        results={}
        for ticker,(file,i,revenue,net,end,witness) in CASES.items():
            if ticker=="AAPL":r,raw=next((r,b) for r,b in sup.values() if r["file"]==file)
            else:r=cap.records[file];raw=cap.z.read(file)
            parser=Tables();parser.feed(raw.decode("utf-8","replace"));tab=parser.tables[i];header=" ".join(c for row in tab[:4] for c,_ in row)
            if witness not in header or not re.search(r"three months ended|quarter ended",header,re.I):raise ValueError("period witness missing")
            replay=json.loads((a.replay_dir/f"{ticker}-actual-replay.json").read_text())
            row=next(x for x in replay["quarterly"] if x["end"]==end)
            fields={}
            for metric,label in (("revenue",revenue),("netIncome",net)):
                direct=amount(tab,label);calculated=row.get(metric)
                fields[metric]={"directReleaseUSD":direct,"calculatedCompanyFactsUSD":calculated,"differenceUSD":calculated-direct,"status":"exact_match" if direct==calculated else "difference_requires_precision_review","officialRow":label}
            results[ticker]={"periodEnd":end,"sourceURL":r["url"],"sourceSHA256":r["sha256"],"reviewTable":i,"fields":fields}
        a.out.write_text(json.dumps(results,indent=2)+"\n");print(json.dumps(results,indent=2))
    finally:cap.close()
if __name__=="__main__":main()
