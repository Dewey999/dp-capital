"""Build only reviewed public SEC statement evidence. Run in replay directory."""
import base64,csv,hashlib,json
from pathlib import Path
directory=Path(__file__).resolve().parents[1]/'assets/sec'
receipts=json.loads(Path('receipts.json').read_text())
prospectus=list(csv.DictReader(Path('prospectus.csv').read_text().splitlines()))
for symbol in ('ANT','SPCX'):
    c=receipts[symbol]['core']
    assert c['identityVerified'] and not c['partial']
    packet=dict(ticker=symbol,asOf=c['asOf'],freshness=c.get('statementFreshness'),quarterly=[],annual=[])
    if symbol in ('ANT','SPCX'):
        sub=json.loads(Path(symbol+'submissions.json').read_text())
        rec=sub['filings']['recent']
        i=rec['form'].index('424B4')
        acc=rec['accessionNumber'][i]
        filed=rec['filingDate'][i]
        packet.update(cik=int(sub['cik']),prospectus=True)
        for r in prospectus:
            if r['symbol']!=symbol:continue
            end=r['end']
            start=end[:4]+('-01-01' if r['period']=='annual' else f'-{int(end[5:7])-2:02}-01')
            fact=dict(url=r['source'],accession=acc,filed=filed,start=start,end=end,form='424B4')
            assert f"/{int(sub['cik'])}/{acc.replace('-','')}/" in r['source']
            row=dict(start=start,end=end,filed=filed,accession=acc,provenance={},historicalBasis='SEC IPO prospectus · as reported, before any later recast')
            for k in ('revenue','netIncome','dilutedEps'):
                if r[k]:
                    row[k]=float(r[k])
                    row['provenance'][k]=dict(method='reported',facts=[fact])
            packet[r['period']].append(row)
    raw=(json.dumps(packet,separators=(',',':'),allow_nan=False)+'\n').encode()
    (directory/(symbol+'.json')).write_bytes(raw)
    print(symbol, 'sha256-'+base64.b64encode(hashlib.sha256(raw).digest()).decode())
