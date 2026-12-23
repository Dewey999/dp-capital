"""Offline tests of actual owner-collected 13F pairs from SEC Archives."""
import hashlib,json,sys,zipfile
from institutional_13f import extract_manager_positions,_one
from filing_extract import _parse,_children
def run(path):
    z=zipfile.ZipFile(path);manifest=json.loads(z.read('manifest.json'));source={}
    for x in manifest['requests']:
        raw=z.read(x['file']);assert x['status']=='ok' and len(raw)==x['bytes'] and hashlib.sha256(raw).hexdigest()==x['sha256']
        source[x['file']]=x
    out={}
    for name,cik,filed,period,cusip,klass in [('VY',1628622,'2026-08-18','2026-06-30','84615Q103','CLASS A COM STK'),('McIlrath-Eck',1701714,'2026-11-17','2026-09-30','67066G104','COM')]:
        h='13F/'+name+'/header.xml';t='13F/'+name+'/table.xml';header=z.read(h);table=z.read(t)
        result=extract_manager_positions(header,table,manager_cik=cik,filing_date=filed,report_date=period,cusip=cusip,security_class=klass,header_url=source[h]['url'],table_url=source[t]['url'])
        r=_parse(header);entries=_children(_parse(table),'infoTable');declared=_one(r,'formData/summaryPage/tableValueTotal');summed=sum(_one(x,'value') for x in entries)
        out[name]={'acceptedRows':result,'headerEntryCount':_one(r,'formData/summaryPage/tableEntryTotal'),'actualEntryCount':len(entries),
                   'headerTotalUsd':declared,'sumEntriesUsd':summed,'differenceUsd':summed-declared,
                   'headerUrl':source[h]['url'],'tableUrl':source[t]['url'],'disposition':'verified bounded manager row, no aggregate' if result else 'withheld: reported header total differs from actual entry sum'}
    return out
if __name__=='__main__':
    print(json.dumps(run(sys.argv[1]),indent=2))
