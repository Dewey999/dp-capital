"""Owner-captured actual SEC sources; no network or credentials."""
import datetime as dt
import hashlib,json,sys,zipfile
from foreign_issuer_evidence import annual_evidence,ratio_evidence,quarterly_release,quarterly_statement
from tsm_evidence_review import quarter,annual

def verify(z):
    m=json.loads(z.read('manifest.json'))
    for r in m['requests']:
        b=z.read(r['file'])
        assert r['status']=='ok' and len(b)==r['bytes'] and hashlib.sha256(b).hexdigest()==r['sha256']
    return {r['file']:r for r in m['requests']}

def run(base,supp):
    z,q=zipfile.ZipFile(base),zipfile.ZipFile(supp);m,n=verify(z),verify(q)
    # Replay harness identifies capture, never runtime parser.
    sym='TSM';cik=1046179
    args=dict(submissions=json.loads(z.read(sym+'/submissions.json')),cik=cik,ticker=sym,asof=dt.date(2026,12,23))
    ins=next(r for r in m.values() if r['file'].startswith(sym+'/') and r['file'].endswith('_htm.xml'))
    idx=next(r for r in m.values() if r['file'].startswith(sym+'/') and r['file'].endswith('index.json'))
    a=annual_evidence(z.read(ins['file']),url=ins['url'],**args);assert a
    old=annual(z.read(ins['file']),url=ins['url']);assert old
    for k,v in old['fields'].items():assert a['annual'][0]['fields'][k]['value']==v
    r=ratio_evidence(q.read('ADR-ratio.htm'),annual=a,url=n['ADR-ratio.htm']['url'],index_raw=z.read(idx['file']),**args);assert r
    rows=[]
    for name in ('Q4-2025.htm','Q1-2026.htm','Q2-2026.htm','Q3-2026.htm'):
        row=quarterly_release(q.read(name),annual=a,ratio=r,url=n[name]['url'],**args);assert row
        rows.append(row)
    qr=quarter(q.read('quarterly-statement.htm'),q.read('Q3-2026.htm'),qurl=n['quarterly-statement.htm']['url'],rurl=n['Q3-2026.htm']['url']);assert qr
    assert abs(rows[-1]['reportedRevenue']-qr['revenue'])<=5_000_000
    assert abs(rows[-1]['reportedNetIncome']-qr['netIncomeAttributableToParent'])<=5_000_000
    assert rows[-1]['reportedAdrDilutedEps']['value']==qr['adrDilutedEps']['value']
    qs=quarterly_statement(q.read('quarterly-statement.htm'),release=rows[-1],annual=a,url=n['quarterly-statement.htm']['url'],**args);assert qs
    assert qs['current']=={'end':qr['quarterEnd'],'revenue':qr['revenue'],'parentNetIncome':qr['netIncomeAttributableToParent'],'ordinaryDilutedEps':qr['ordinaryDilutedEps']}
    assert qs['priorSamePeriod']=={'end':'2025-09-30','revenue':qr['priorSameQuarter']['revenue'],'parentNetIncome':qr['priorSameQuarter']['netIncomeAttributableToParent'],'ordinaryDilutedEps':qr['priorSameQuarter']['ordinaryDilutedEps']}
    facts=json.loads(z.read(sym+'/companyfacts.json'))['facts']['ifrs-full'];matches=[]
    for p in a['annual']:
        for k,v in p['fields'].items():
            if not v:continue
            unit=v['unit'].replace('/share','/shares')
            candidates=[x for tag in v['concepts'] for x in facts.get(tag,{}).get('units',{}).get(unit,[]) if x.get('form')=='20-F' and x.get('start')==p['start'] and x.get('end')==p['end'] and x.get('filed','')<=a['filing']['filed']]
            filed=max((x['filed'] for x in candidates),default=None)
            found={x['val'] for x in candidates if x['filed']==filed}
            matches.append({'end':p['end'],'field':k,'value':v['value'],'companyfactsValues':sorted(found),'companyfactsAccession':sorted({x['accn'] for x in candidates if x['filed']==filed}),'exact':found=={v['value']},'status':'corroborated earlier filing' if found=={v['value']} else 'missing' if not found else 'conflict'})
    return {'verifiedCaptureFiles':len(m)+len(n),'annual':a,'ratio':r,'quarters':rows,'detailedQ3IndependentProof':qr,'genericInterimStatement':qs,'companyFactsCrossCheck':matches}

if __name__=='__main__':
    print(json.dumps(run(sys.argv[1],sys.argv[2]),indent=2))
