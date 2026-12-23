"""Evidence-only direct tagged foreign 6-K interim. No HTTP, no runtime route.

Requires exact accession selection, current submissions identity and actual
official same-accession document/data tables, no filename guess, strict
document period and same-currency fact scopes. No USD/ADR/TTM projection.
"""
import datetime as dt,re
from decimal import Decimal
from urllib.parse import urljoin,urlsplit
from foreign_discovery import sixk_target,HOST
from foreign_index_discovery import DocTables,_doc_link
from foreign_issuer_evidence import (parse_xbrl,_contexts,_unit_map,FR,USGAAP,DEI,I,text,day,sha,CURRENCIES,_num,_json_num,
    US_TAGS,US_COST,TAGS,_select_rounded_facts,filing)

class DataTables(DocTables):
    def handle_starttag(self,t,a):
        if t=='table':
            # Only the separately identified SEC data-files table.
            a=[(k,'document format files' if v.casefold()=='data files' else 'ignored') if k=='summary' else (k,v) for k,v in a]
        super().handle_starttag(t,a)

def _index_proof(index_raw,index_url,target):
    if not isinstance(index_raw,bytes) or len(index_raw)>2_000_000:return None
    if index_url not in {HOST+target['base']+target['accession']+'-index.htm',HOST+target['base']+target['accession']+'-index.html'}:return None
    d=DocTables();x=DataTables()
    try:v=index_raw.decode('utf-8','strict');d.feed(v);x.feed(v)
    except (UnicodeError,ValueError):return None
    header=['seq','description','document','type','size']
    for parser in (d,x):
        if len(parser.tables)!=1 or not parser.tables[0] or [v[0].casefold() for v in parser.tables[0][0]]!=header:return None
    rows=[r for r in d.tables[0][1:] if len(r)==5 and r[3][0]=='6-K']
    if len(rows)!=1 or len(rows[0][2][1])!=1:return None
    actual=_doc_link(index_url,rows[0][2][1][0],target['base'])
    if actual!=HOST+target['base']+target['primary'] or rows[0][2][0] not in (target['primary'],target['primary']+' iXBRL'):return None
    rows=[r for r in x.tables[0][1:] if len(r)==5 and r[1][0].casefold()=='extracted xbrl instance document' and r[3][0]=='XML']
    if len(rows)!=1 or len(rows[0][2][1])!=1:return None
    name=rows[0][2][0];size=rows[0][4][0];href=rows[0][2][1][0]
    if not re.fullmatch(r'[A-Za-z0-9_.-]+\.xml',name) or not size.isdigit() or not 0<int(size)<=12_000_000:return None
    actual=urlsplit(urljoin(index_url,href))
    if (actual.scheme,actual.netloc,actual.path,actual.query,actual.fragment)!=('https','www.sec.gov',target['base']+name,'',''):return None
    return {'indexUrl':index_url,'indexSha256':sha(index_raw),'primaryUrl':HOST+target['base']+target['primary'],
            'instanceUrl':HOST+actual.path,'instanceBytes':int(size)}

def _native_interim_currency(root,ctx,uri,end):
    # Exact consolidated interim basis note, full YTD/quarter duration context.
    names='|'.join(re.escape(x) for x in sorted(CURRENCIES,key=len,reverse=True))
    pattern=r'\bunless otherwise stated, monetary amounts are stated in ('+names+r')\b'
    vals=set();notes=set()
    for n in root:
        if n.tag not in {'{'+uri+'}'+k for k in ('DisclosureOfGeneralInformationAboutFinancialStatementsExplanatory','DisclosureOfBasisOfPreparationOfFinancialStatementsExplanatory')} or not n.text:continue
        c=ctx.get(n.get('contextRef'))
        if not c or not c[0] or c[1]!=end or not 75<=(end-c[0]).days+1<=300:continue
        s=text(n.text.encode()) or ''
        # Require explicit interim consolidated financial statement identity.
        if not re.search(r'\binterim condensed consolidated financial statements\b',s,re.I):continue
        for m in re.finditer(pattern,s,re.I):vals.add(CURRENCIES[m[1].casefold()]);notes.add(m.group())
    return (next(iter(vals)),sorted(notes)) if len(vals)==1 else (None,[])

def interim_evidence(instance,index_raw,*,submissions,cik,ticker,index_url,accession,report_end,asof,annual=None):
    t=sixk_target(submissions,cik,ticker,asof,accession=accession,report_end=report_end)
    if not t:return None
    proof=_index_proof(index_raw,index_url,t)
    if not proof or not isinstance(instance,bytes) or len(instance)!=proof['instanceBytes']:return None
    try:root,ns=parse_xbrl(instance)
    except (TypeError,ValueError):return None
    ctx=_contexts(root,cik);end=day(report_end)
    def dei(name):return {(n.text or '').strip() for n in root if re.fullmatch(r'\{'+DEI+r'\}'+name,n.tag) and n.get('contextRef') in ctx and ctx[n.get('contextRef')][1]==end}
    if dei('DocumentType')!={'6-K'} or dei('DocumentPeriodEndDate')!={report_end}:return None
    yearend=dei('CurrentFiscalYearEndDate')
    if len(yearend)!=1 or not re.fullmatch(r'--\d{2}-\d{2}',next(iter(yearend))):return None
    ifrs={v for vv in ns.values() for v in vv if re.fullmatch(FR,v)};us={v for vv in ns.values() for v in vv if re.fullmatch(USGAAP,v)}
    if len(ifrs|us)!=1:return None
    is_us=bool(us);uri=next(iter(ifrs|us))
    if is_us:
        # Current quarter must independently match a verified prior foreign
        # annual's reporting currency and issuer/standard; no majority units.
        if not isinstance(annual,dict) or annual.get('issuerCik')!=cik or annual.get('ticker')!=ticker or annual.get('accountingBasis')!='issuer reported US GAAP' or not annual.get('ordinaryPerShareEvidence'):return None
        f=annual.get('filing',{});a=filing(submissions,cik=cik,ticker=ticker,url=f.get('url'),forms={'20-F','40-F'},asof=asof)
        if a!=f or day(f['reportDate'])>=end or not 1<=(end-day(f['reportDate'])).days<=380:return None
        currency=annual.get('currency');note={'method':'verified preceding annual presentation currency; current facts explicitly tagged in same unit','annualSource':f['url'],'annualSha256':annual.get('sha256'),'currency':currency}
    else:
        currency,notes=_native_interim_currency(root,ctx,uri,end);note={'method':'explicit current consolidated interim native presentation currency','sourceText':notes,'currency':currency}
    if not isinstance(currency,str) or currency not in set(CURRENCIES.values()):return None
    units=_unit_map(root,ns,currency)
    if not units:return None
    periods=sorted({p for p in ctx.values() if p[0] and p[1]==end and 75<=(p[1]-p[0]).days+1<=105})
    if len(periods)!=1:return None
    current=periods[0]
    def vals(p,tags,unit):
        found={}
        for tag in tags:
            nodes=[n for n in root if n.tag=='{'+uri+'}'+tag and ctx.get(n.get('contextRef'))==p and units.get(n.get('unitRef'))==unit]
            if not nodes:continue
            v,precision=_select_rounded_facts(nodes)
            if _json_num(v) is None:return None
            found[tag]={'value':_json_num(v),'unit':unit,'concept':tag,**({'reportedPrecisionEvidence':precision} if precision else {})}
        return next(iter(found.values())) if len(found)==1 else None
    mapping=US_TAGS if is_us else TAGS
    def row(p):
        fields={k:vals(p,tags,currency+'/share' if k=='ordinaryDilutedEps' else currency) for k,tags in mapping.items()}
        revenue=fields['revenue'];gross=fields['grossProfit']
        val=lambda f:None if f is None else Decimal(str(f['value']))
        if is_us:
            cost=vals(p,US_COST,currency)
            fields['costOfSales']=cost
            if not all((revenue,cost,gross)) or val(revenue)-val(cost)!=val(gross):fields['revenue']=None
            fields['revenueBasis']='consolidated revenue; exact revenue minus cost equals gross profit'
        else:
            # Financial/banking revenue is net interest + noninterest; never
            # mix gross interest or arbitrary operating subtotal.
            net=vals(p,('InterestRevenueExpenseNet',),currency);non=vals(p,('NonInterestIncome',),currency)
            fields['netInterestIncome']=net;fields['nonInterestIncome']=non
            if net or non:
                if not all((revenue,net,non)) or val(revenue)!=val(net)+val(non):fields['revenue']=None
                fields['revenueBasis']='reported net interest income plus noninterest income'
            else:
                cost=vals(p,('CostOfSales',),currency);fields['costOfSales']=cost
                if revenue and revenue['concept']=='Revenue' and cost is None and gross is None:
                    # Standard IFRS consolidated Revenue is a direct fact.
                    # Without verified standardized components, do not label
                    # it normalized bank net revenue or infer extensions.
                    fields['revenueBasis']='issuer reported consolidated IFRS Revenue; components not independently classified'
                else:
                    if not all((revenue,cost,gross)) or val(revenue)-val(cost)!=val(gross):fields['revenue']=None
                    fields['revenueBasis']='consolidated revenue; exact revenue minus cost equals gross profit'
            fields['netIncomeConsolidated']=vals(p,('ProfitLoss',),currency)
            fields['netIncomeAvailableToOrdinaryHolders']=vals(p,('ProfitLossAttributableToOrdinaryEquityHoldersOfParentEntity',),currency)
        return {'start':str(p[0]),'end':str(p[1]),'fields':fields}
    result=row(current)
    # Require both independent reported revenue and parent income before
    # surfacing a partial table. EPS only explicit ordinary/common scope.
    if not result['fields']['revenue'] or not result['fields']['netIncomeAttributableToParent']:return None
    eps_scope=None
    for n in root:
        if n.tag not in {'{'+uri+'}'+k for k in ('EarningsPerShareTextBlock','DisclosureOfEarningsPerShareExplanatory','EarningsPerShareExplanatory')} or not n.text:continue
        c=ctx.get(n.get('contextRef'))
        if not c or c[1]!=end:continue
        v=text(n.text.encode()) or ''
        m=re.search(r'\b(?:income\s*\(loss\) attributable to ordinary shareholders|net income available to common shareholders)\b',v,re.I)
        if m:eps_scope=m.group();break
    if not eps_scope:result['fields']['ordinaryDilutedEps']=None
    return {'status':'research-only','ticker':ticker,'issuerCik':cik,'accountingBasis':'issuer reported US GAAP' if is_us else 'issuer reported IFRS',
            'currency':currency,'currencyEvidence':note,'epsScope':eps_scope,'fiscalYearEnd':next(iter(yearend)),
            'accession':accession,'filed':t['filed'],'period':result,'source':{**proof,'instanceSha256':sha(instance)},
            'limits':'direct quarter evidence only; no derived quarter, no ADR valuation, no annual, TTM or generic core replacement'}
