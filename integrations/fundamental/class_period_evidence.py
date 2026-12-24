"""Research-only, exact historical class-specific quarterly diluted EPS.

No fetching, no generic-core/valuation/TTM substitution. Exact official
same-accession directory evidence plus original 10-Q metadata and registered
class title on that same XBRL filing. Applies only to exact missing core row
periods. Never computes a quarter, maps an issuer-specific member, or converts
basic EPS/ordinary/ADS.
"""
import datetime as dt,hashlib,json,re
from decimal import Decimal
from urllib.parse import urlsplit
from filing_extract import parse_xbrl
from beneficial_extract import registered_security_scope,_title_key
from foreign_issuer_evidence import day
from q4_exhibit_validation import parse_number
I='{http://www.xbrl.org/2003/instance}'
DI='{http://xbrl.org/2006/xbrldi}'
DEI=r'https?://xbrl\.sec\.gov/dei/\d{4}'
GAAP=r'https?://fasb\.org/us-gaap/\d{4}'
ACC=re.compile(r'\d{10}-\d{2}-\d{6}')
DOC=re.compile(r'[A-Za-z0-9_.-]+\.htm')
def _sha(raw):return hashlib.sha256(raw).hexdigest()
def _metadata(sub,cik,ticker,accession,asof):
    if not isinstance(sub,dict) or str(sub.get('cik','')).lstrip('0')!=str(cik) or not isinstance(sub.get('tickers'),list) or ticker not in {str(t).upper().replace('.','-') for t in sub['tickers']}:return None
    if not isinstance(accession,str) or not ACC.fullmatch(accession):return None
    rec=sub.get('filings',{}).get('recent',{})
    columns=[rec.get(k) for k in ('form','accessionNumber','reportDate','filingDate','primaryDocument')]
    if any(not isinstance(x,list) for x in columns) or len({len(x) for x in columns})!=1:return None
    rows=list(zip(*columns))
    w=[r for r in rows if r[0]=='10-Q' and r[1]==accession and day(r[2]) and day(r[3]) and day(r[2])<=day(r[3])<=asof and isinstance(r[4],str) and DOC.fullmatch(r[4])]
    if len(w)!=1:return None
    fo,acc,report,filed,doc=w[0]
    if any(f in ('10-Q','10-Q/A') and r==report and a!=acc and day(fd) and day(fd)<=asof for f,a,r,fd,d in rows):return None
    return {'form':fo,'accession':acc,'reportDate':report,'filed':filed,'primary':doc}
def _index(index,meta,cik,index_url,source_url):
    if not isinstance(index,bytes) or len(index)>2_000_000:return None
    base=f'/Archives/edgar/data/{cik}/{meta["accession"].replace("-","")}/'
    expected=meta['primary'][:-4]+'_htm.xml'
    if index_url!='https://www.sec.gov'+base+'index.json' or source_url!='https://www.sec.gov'+base+expected:return None
    try:
        d=json.loads(index)['directory'];items=d['item'];names=[r['name'] for r in items];match=[r for r in items if r['name']==expected]
        if d['name']!=base.rstrip('/') or len(items)>1000 or len(names)!=len(set(names)) or meta['primary'] not in names or len(match)!=1:return None
        if any(not isinstance(n,str) or not re.fullmatch(r'[A-Za-z0-9_.-]+',n) or n in ('.','..') for n in names):return None
        size=match[0].get('size')
        if not str(size).isdigit() or not 1<=int(size)<=12_000_000:return None
    except (KeyError,ValueError,TypeError):return None
    return int(size)

def extract_selected_class_quarter(instance,index,*,submissions,core,annual_proof,cik,ticker,accession,index_url,source_url,asof):
    if not isinstance(core,dict) or core.get('ticker')!=ticker or core.get('identityVerified') is not True or core.get('partial') is not False:return None
    if not isinstance(annual_proof,dict) or annual_proof.get('ticker')!=ticker or annual_proof.get('issuerCik')!=cik or annual_proof.get('currency')!='USD/share':return None
    letter=annual_proof.get('classLetter');title=annual_proof.get('selectedTitle')
    if not isinstance(letter,str) or not re.fullmatch(r'[A-Z]',letter) or _title_key(title)!=f'class {letter.lower()} common stock':return None
    m=_metadata(submissions,cik,ticker,accession,asof)
    if not m:return None
    size=_index(index,m,cik,index_url,source_url)
    if not size or not isinstance(instance,bytes) or len(instance)!=size:return None
    try:root,ns=parse_xbrl(instance)
    except (TypeError,ValueError):return None
    if root.tag!=I+'xbrl':return None
    ids=[n.get('id') for n in root if n.tag in (I+'context',I+'unit')]
    if any(not x for x in ids) or len(ids)!=len(set(ids)):return None
    scope=registered_security_scope(root,issuer_cik=cik,ticker=ticker,source_url=source_url,filed=m['filed'],report_date=m['reportDate'])
    if not scope or _title_key(scope['registeredTitle'])!=_title_key(title) or sum(_title_key(r['title'])==_title_key(title) for r in scope['listedTitles'])!=1:return None
    gaaps={v for urls in ns.values() for v in urls if re.fullmatch(GAAP,v)}
    if len(gaaps)!=1:return None
    gaap=next(iter(gaaps))
    def qname(q,u,k):
        a,sep,b=(q or '').strip().partition(':')
        return bool(sep and ns.get(a)=={u} and b==k) or (not sep and ns.get('')=={u} and a==k)
    current=day(m['reportDate']);rows=core.get('quarterly',[])
    if not isinstance(rows,list):return None
    cur=[r for r in rows if isinstance(r,dict) and r.get('end')==m['reportDate'] and r.get('dilutedEps') is None and day(r.get('start'))]
    if len(cur)!=1:return None
    st=day(cur[0]['start'])
    prior=[r for r in rows if isinstance(r,dict) and day(r.get('end')) and day(r.get('start')) and r.get('dilutedEps') is None and 350<=(current-day(r['end'])).days<=380 and abs((current-st).days-(day(r['end'])-day(r['start'])).days)<=7]
    if len(prior)!=1 or not 70<=(current-st).days+1<=110:return None
    p=prior[0];target={(st,current),(day(p['start']),day(p['end']))}
    valid={};cover=set()
    for n in root:
        if n.tag!=I+'context':continue
        ent=n.find(I+'entity');per=n.find(I+'period')
        if ent is None or per is None or len(n)!=2 or len(ent) not in (1,2):continue
        ident=ent.find(I+'identifier')
        if ident is None or ident.get('scheme')!='http://www.sec.gov/CIK' or (ident.text or '').lstrip('0')!=str(cik):continue
        end=day(per.findtext(I+'endDate') or per.findtext(I+'instant'))
        if len(ent)==1 and end==current:cover.add(n.get('id'));continue
        if len(ent)!=2 or len(per)!=2:continue
        seg=ent.find(I+'segment')
        if seg is None or len(seg)!=1 or seg[0].tag!=DI+'explicitMember':continue
        axis=seg[0]
        if not qname(axis.get('dimension'),gaap,'StatementClassOfStockAxis') or not qname(axis.text,gaap,'CommonClass'+letter+'Member'):continue
        period=(day(per.findtext(I+'startDate')),end)
        if period in target:valid[n.get('id')]=period
    def meta_value(tag):return {(n.text or '').strip() for n in root if re.fullmatch(r'\{'+DEI+r'\}'+tag,n.tag) and n.get('contextRef') in cover}
    cik_meta=meta_value('EntityCentralIndexKey')
    focus=meta_value('DocumentFiscalPeriodFocus')
    if (meta_value('DocumentType')!={'10-Q'} or meta_value('DocumentPeriodEndDate')!={str(current)} or
        meta_value('AmendmentFlag') not in ({'false'},{'0'}) or len(cik_meta)!=1 or
        not next(iter(cik_meta)).isdigit() or int(next(iter(cik_meta)))!=cik or
        len(focus)!=1 or next(iter(focus)) not in ('Q1','Q2','Q3')):return None
    units=set()
    for n in root:
        if n.tag!=I+'unit' or len(n)!=1 or n[0].tag!=I+'divide' or len(n[0])!=2:continue
        u,d=n[0].find(I+'unitNumerator'),n[0].find(I+'unitDenominator')
        if u is not None and d is not None and len(u)==len(d)==1 and u[0].tag==d[0].tag==I+'measure' and qname(u[0].text,'http://www.xbrl.org/2003/iso4217','USD') and qname(d[0].text,'http://www.xbrl.org/2003/instance','shares'):units.add(n.get('id'))
    values={}
    for n in root:
        if n.tag!='{'+gaap+'}EarningsPerShareDiluted' or n.get('contextRef') not in valid:continue
        if n.get('unitRef') not in units or len(n) or n.get('precision') is not None:return None
        v=parse_number(n.text or '');d=n.get('decimals')
        if v is None or not isinstance(d,str) or not re.fullmatch(r'INF|-?\d{1,2}',d):return None
        values.setdefault(valid[n.get('contextRef')],set()).add((v,d))
    if set(values)!=target or any(len(v)!=1 for v in values.values()):return None
    def receipt(st,ed):
        value,decimals=next(iter(values[(st,ed)]))
        return {'start':str(st),'end':str(ed),'value':value,'decimals':decimals}
    return {'status':'verified-review-only','ticker':ticker,'issuerCik':cik,'selectedTitle':scope['registeredTitle'],'classLetter':letter,'currency':'USD/share',
            'method':'same_original_10Q_reported_diluted_EPS_exact_standard_common_class_member','source':source_url,'sourceSha256':_sha(instance),
            'indexSource':index_url,'indexSha256':_sha(index),'accession':accession,'filed':m['filed'],'current':receipt(st,current),
            'priorComparable':receipt(day(p['start']),day(p['end'])),'reviewOnlyNoValuation':True,
            'basis':'Historical selected class diluted EPS directly reported in one original SEC 10-Q; as-filed comparative, not a generic per-share conversion.'}
