"""Review-only deterministic foreign issuer evidence adapter.

Caller supplies already retrieved public SEC files, submissions, exact URLs.
No fetching. No changes to the US-GAAP dashboard normalization path.
Native currency only; separate reported translated ADR EPS, not a P/E input.
"""
import datetime as dt
import hashlib
import re
import xml.etree.ElementTree as ET
import json
from decimal import Decimal, InvalidOperation
from filing_extract import parse_xbrl,_issuer_context,_local,_num,_json_num
from html.parser import HTMLParser


class _Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.parts=[];self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ("script","style","noscript","ix:header"):self.skip+=1
        if tag in ("td","th","tr","p","div","br","table"):self.parts.append(" ")
    def handle_endtag(self,tag):
        if tag in ("script","style","noscript","ix:header") and self.skip:self.skip-=1
        if tag in ("td","th","tr","p","div","br","table"):self.parts.append(" ")
    def handle_data(self,data):
        if not self.skip:self.parts.append(data)
def text(raw):
    if not isinstance(raw,bytes) or not raw or len(raw)>15_000_000:return None
    try:
        h=_Text();h.feed(raw.decode("utf-8-sig","strict"));h.close()
        return re.sub(r"\s+"," "," ".join(h.parts)).strip()
    except (UnicodeError,ValueError):return None

I='{http://www.xbrl.org/2003/instance}'
FR=r'https?://xbrl\.ifrs\.org/taxonomy/\d{4}-\d{2}-\d{2}/ifrs-full'
DEI=r'https?://xbrl\.sec\.gov/dei/\d{4}'
USGAAP=r'https?://fasb\.org/us-gaap/\d{4}'
# Names/codes unambiguous only. Generic dollars, pounds, yuan not accepted.
CURRENCIES={
 'new taiwan dollars':'TWD','new taiwan dollar':'TWD','united states dollars':'USD','u.s. dollars':'USD','us dollars':'USD','united states dollar':'USD','u.s. dollar':'USD','us dollar':'USD',
 'canadian dollars':'CAD','euros':'EUR','euro':'EUR','pounds sterling':'GBP','british pounds sterling':'GBP',
 'japanese yen':'JPY','swiss francs':'CHF','australian dollars':'AUD','hong kong dollars':'HKD','singapore dollars':'SGD',
 'south korean won':'KRW','renminbi':'CNY','chinese renminbi':'CNY','indian rupees':'INR','danish kroner':'DKK',
 'swedish kronor':'SEK','norwegian kroner':'NOK','brazilian reais':'BRL','mexican pesos':'MXN',
}
MONEY={'TWD':'NT$','USD':'US$','CAD':'C$','EUR':'€','GBP':'£','JPY':'¥','CHF':'CHF','AUD':'A$','HKD':'HK$','SGD':'S$'}
TAGS={'revenue':('Revenue','RevenueFromContractsWithCustomers'), 'netIncomeAttributableToParent':('ProfitLossAttributableToOwnersOfParent',),
      'grossProfit':('GrossProfit',),'operatingIncome':('ProfitLossFromOperatingActivities',),
      'ordinaryDilutedEps':('DilutedEarningsLossPerShare',),'ocf':('CashFlowsFromUsedInOperatingActivities',),
      'capex':('PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities',)}
INSTANT={'cash':('CashAndCashEquivalents',),'currentAssets':('CurrentAssets',),'currentLiabilities':('CurrentLiabilities',),
         'equityAttributableToParent':('EquityAttributableToOwnersOfParent',)}

def day(v):
    try:return dt.date.fromisoformat(v)
    except (ValueError,TypeError):return None

def sha(b):return hashlib.sha256(b).hexdigest()

def filing(submissions,*,cik,ticker,url,forms,asof):
    if not isinstance(submissions,dict) or str(submissions.get('cik','')).lstrip('0')!=str(cik):return None
    symbols=submissions.get('tickers')
    if not isinstance(symbols,list) or ticker not in symbols:return None
    if not isinstance(url,str):return None
    m=re.fullmatch(r'https://www\.sec\.gov/Archives/edgar/data/(\d+)/(\d{18})/([A-Za-z0-9_.-]+)',url)
    if not m or int(m[1])!=int(cik):return None
    r=submissions.get('filings',{}).get('recent',{})
    keys=('accessionNumber','form','filingDate','reportDate','primaryDocument')
    matches=[]
    for accession,form,filed,reported,doc in zip(*(r.get(k,[]) for k in keys)):
        if not isinstance(accession,str) or not re.fullmatch(r'\d{10}-\d{2}-\d{6}',accession):continue
        if accession.replace('-','')!=m[2] or form not in forms:continue
        f,e=day(filed),day(reported)
        if not f or not e or not e<=f<=asof:continue
        matches.append({'accession':accession,'form':form,'filed':filed,'reportDate':reported,'primaryDocument':doc,'filename':m[3],'url':url})
    return matches[0] if len(matches)==1 else None

def _qname(q,ns,uri,local):
    a,sep,b=(q or '').strip().partition(':')
    return (ns.get(a)=={uri} and b==local) if sep else (ns.get('')=={uri} and a==local)

def _contexts(root,cik):
    nodes=[n for n in root if n.tag==I+'context']
    if any(not n.get('id') for n in nodes) or len({n.get('id') for n in nodes})!=len(nodes):return {}
    result={}
    for n in nodes:
        if len(n)!=2 or not _issuer_context(n,cik):continue
        ent=n.find(I+'entity');p=n.find(I+'period')
        if ent is None or p is None or len(ent)!=1:continue
        if len(p)==2:
            s,e=day(p.findtext(I+'startDate')),day(p.findtext(I+'endDate'))
            if s and e and s<=e:result[n.get('id')]=(s,e)
        elif len(p)==1:
            e=day(p.findtext(I+'instant'))
            if e:result[n.get('id')]=(None,e)
    return result

def _unit_map(root,ns,currency):
    nodes=[n for n in root if n.tag==I+'unit']
    if any(not n.get('id') for n in nodes) or len({n.get('id') for n in nodes})!=len(nodes):return {}
    out={};iso='http://www.xbrl.org/2003/iso4217'
    for n in nodes:
        if len(n)!=1:continue
        a=n[0]
        if a.tag==I+'measure' and _qname(a.text,ns,iso,currency):out[n.get('id')]=currency
        if a.tag==I+'divide' and len(a)==2:
            num,den=a.find(I+'unitNumerator'),a.find(I+'unitDenominator')
            if num is not None and den is not None and len(num)==len(den)==1 and num[0].tag==den[0].tag==I+'measure' and _qname(num[0].text,ns,iso,currency) and _qname(den[0].text,ns,'http://www.xbrl.org/2003/instance','shares'):
                out[n.get('id')]=currency+'/share'
    return out

def _currency(root,contexts,nsuri,end):
    # Require issuer's explicit consolidated presentation currency disclosure,
    # not majority unit frequency (which can confuse convenience translation).
    found=set();proof=[]
    names='|'.join(re.escape(x) for x in sorted(CURRENCIES,key=len,reverse=True))
    old_pattern=r'\bpresentation currency of the consolidated financial statements (?:are both|is|was) ('+names+r')\b'
    # Verified same-period consolidated accounting-policy/basis disclosure.
    # Explicit presentation is mandatory; functional-currency-only notes,
    # exchange-rate tables, subsidiary currencies and unit frequency are not proof.
    policy_tags={'DescriptionOfAccountingPolicyForForeignCurrencyTranslationExplanatory',
                 'DisclosureOfMaterialAccountingPolicyInformationExplanatory'}
    basis_tags=policy_tags|{'DisclosureOfGeneralInformationAboutFinancialStatementsExplanatory',
                            'DisclosureOfBasisOfPreparationOfFinancialStatementsExplanatory'}
    if re.fullmatch(USGAAP,nsuri):
        basis_tags={'BusinessDescriptionAndAccountingPoliciesTextBlock',
                    'ForeignCurrencyTransactionsAndTranslationsPolicyTextBlock',
                    'BasisOfAccountingPolicyPolicyTextBlock'}
        policy_tags=set()
    declarations=(r'\b(?:the )?consolidated financial statements are presented in ('+names+r')\b',
                  r'\ball amounts included in the consolidated financial statements are reported in (?:millions|thousands) of ('+names+r')\b',
                  r'\b(?:the accompanying )?consolidated financial statements are stated in (?:millions|thousands) of ('+names+r')\b')
    for n in root:
        if n.tag not in {'{'+nsuri+'}'+k for k in basis_tags}:continue
        ctx=contexts.get(n.get('contextRef'))
        if not ctx or ctx[1]!=end or not n.text:continue
        v=text(n.text.encode('utf-8'))
        if not v:continue
        patterns=[]
        if n.tag in {'{'+nsuri+'}'+k for k in policy_tags}:patterns.append(old_pattern)
        # New wording must be on the full annual duration context, not an
        # instant, comparative, subsidiary or dimensional context.
        if ctx[0] and 350<=(ctx[1]-ctx[0]).days+1<=380:patterns.extend(declarations)
        for pattern in patterns:
            for m in re.finditer(pattern,v,re.I):
                currency=CURRENCIES[m[1].casefold()]
                # Explicit adjacent ISO code, if present, must agree. This also
                # prevents interpreting a malformed name/code combination.
                code=re.match(r'\s*\([“"]?([A-Z]{3})[”"]?\)',v[m.end():])
                if code and code[1]!=currency:return None,[]
                found.add(currency);proof.append(m.group())
    return (next(iter(found)),sorted(set(proof))) if len(found)==1 else (None,[])

def _explicit_continuing_scope(root,contexts,uri,end):
    # Only explicit consolidated statement-wide note, never subsidiary/segment.
    tags={'DisclosureOfGeneralInformationAboutFinancialStatementsExplanatory',
          'DisclosureOfBasisOfPreparationOfFinancialStatementsExplanatory',
          'DisclosureOfMaterialAccountingPolicyInformationExplanatory'}
    for n in root:
        if n.tag not in {'{'+uri+'}'+k for k in tags} or not n.text:continue
        ctx=contexts.get(n.get('contextRef'))
        if not ctx or not ctx[0] or ctx[1]!=end or not 350<=(ctx[1]-ctx[0]).days+1<=380:continue
        v=text(n.text.encode('utf-8')) or ''
        m=re.search(r'\ball financial numbers in the consolidated financial statements are based on continuing operations\s*\(unless otherwise noted\)',v,re.I)
        if m:return m.group()
    return None

US_TAGS={'revenue':('RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet'),
         'netIncomeAttributableToParent':('NetIncomeLoss',),'grossProfit':('GrossProfit',),
         'operatingIncome':('OperatingIncomeLoss',),'ordinaryDilutedEps':('EarningsPerShareDiluted',),
         'ocf':('NetCashProvidedByUsedInOperatingActivities',),'capex':('PaymentsToAcquirePropertyPlantAndEquipment',)}
US_INSTANT={'cash':('CashAndCashEquivalentsAtCarryingValue',),'currentAssets':('AssetsCurrent',),
            'currentLiabilities':('LiabilitiesCurrent',),'equityAttributableToParent':('StockholdersEquity',)}
US_COST=('CostOfRevenue','CostOfGoodsAndServicesSold','CostOfGoodsSold')
def _declared_bound(v):
    if v=='INF':return Decimal(0)
    if not isinstance(v,str) or not re.fullmatch(r'-?\d{1,2}',v) or not -12<=int(v)<=8:return None
    return Decimal('.5')*Decimal(10)**(-int(v))

def _select_rounded_facts(nodes):
    parsed=[(_num(n.text),n.get('decimals')) for n in nodes]
    if not parsed or any(v is None for v,_ in parsed):return None,None
    vals={v for v,_ in parsed}
    if len(vals)==1:return next(iter(vals)),None
    declared={(v,d,_declared_bound(d)) for v,d in parsed}
    if any(b is None for _,_,b in declared):return None,None
    narrow=min(b for _,_,b in declared)
    unique={v for v,_,b in declared if b==narrow}
    if len(unique)!=1:return None,None
    best=next(iter(unique))
    lo=max(v-b for v,_,b in declared);hi=min(v+b for v,_,b in declared)
    if lo>hi:return None,None
    return best,{'method':'unique finest declared precision with intersecting source intervals',
                 'reportedValues':[{'value':_json_num(v),'decimals':d} for v,d,b in sorted(declared,key=lambda q:(q[2],q[0],q[1]))]}

def _us_ordinary_eps(root,contexts,uri,end):
    tags={'EarningsPerSharePolicyTextBlock','EarningsPerShareTextBlock'}
    for n in root:
        if n.tag not in {'{'+uri+'}'+k for k in tags} or not n.text:continue
        c=contexts.get(n.get('contextRef'))
        if not c or not c[0] or c[1]!=end or not 350<=(c[1]-c[0]).days+1<=380:continue
        m=re.search(r'\b(?:diluted (?:net )?(?:earnings|income)(?:\s*\(loss\))? per ordinary share|(?:net )?(?:earnings|income)(?:\s*\(loss\))? per ordinary share\s*[-–—]\s*diluted)\b',text(n.text.encode('utf-8')) or '',re.I)
        if m:return m.group()
    return None

def annual_evidence(raw,*,submissions,cik,ticker,url,asof):
    f=filing(submissions,cik=cik,ticker=ticker,url=url,forms={'20-F','40-F'},asof=asof)
    if not f or not isinstance(f['primaryDocument'],str) or f['filename']!=f['primaryDocument'].removesuffix('.htm')+'_htm.xml':return None
    # This is a latest annual snapshot, not arbitrary historic selection.
    rec=submissions['filings']['recent']
    for typ,reported,fd in zip(rec.get('form',[]),rec.get('reportDate',[]),rec.get('filingDate',[])):
        filed,report=day(fd),day(reported)
        if filed and report and filed<=asof and typ in ('20-F','40-F','20-F/A','40-F/A'):
            if report>day(f['reportDate']) or (report==day(f['reportDate']) and typ.endswith('/A') and filed>=day(f['filed'])):return None
    try:root,ns=parse_xbrl(raw)
    except (ValueError,TypeError,ET.ParseError):return None
    end=day(f['reportDate']);contexts=_contexts(root,cik)
    if not contexts:return None
    ifrs={v for vv in ns.values() for v in vv if re.fullmatch(FR,v)}
    us={v for vv in ns.values() for v in vv if re.fullmatch(USGAAP,v)}
    if len(ifrs|us)!=1:return None
    is_us=bool(us);uri=next(iter(ifrs|us))
    concepts=US_TAGS if is_us else TAGS
    instant_concepts=US_INSTANT if is_us else INSTANT
    tags=lambda k:{(n.text or '').strip() for n in root if re.fullmatch(r'\{'+DEI+r'\}'+k,n.tag) and n.get('contextRef') in contexts and contexts[n.get('contextRef')][1]==end}
    if tags('DocumentType')!={f['form']} or tags('DocumentPeriodEndDate')!={f['reportDate']}:return None
    currency,cp=_currency(root,contexts,uri,end)
    if not currency:return None
    ordinary_basis=_us_ordinary_eps(root,contexts,uri,end) if is_us else None
    if is_us and not ordinary_basis:return None
    continuing_scope=_explicit_continuing_scope(root,contexts,uri,end)
    units=_unit_map(root,ns,currency)
    if not units:return None
    annual_periods=sorted({p for p in contexts.values() if p[0] and p[1]<=end and 350<=(p[1]-p[0]).days+1<=380},key=lambda p:p[1],reverse=True)
    def values(period,concepts,unit):
        by={};precision={}
        for tag in concepts:
            nodes=[n for n in root if n.tag=='{'+uri+'}'+tag and contexts.get(n.get('contextRef'))==period and units.get(n.get('unitRef'))==unit]
            if not nodes:continue
            if is_us:
                v,proof=_select_rounded_facts(nodes)
                if proof:precision[tag]=proof
            else:
                vals={_num(n.text) for n in nodes}
                v=next(iter(vals)) if len(vals)==1 else None
            if _json_num(v) is None:return None
            by[tag]=v
        if not by or len(set(by.values()))!=1:return None
        result={'value':_json_num(next(iter(by.values()))),'concepts':list(by),'unit':unit}
        if precision:result['reportedPrecisionEvidence']=precision
        return result
    reported_notes=None
    annual=[]
    for period in annual_periods:
        if sum(p[1]==period[1] for p in annual_periods)!=1:continue
        fs={k:values(period,cs,currency+'/share' if k=='ordinaryDilutedEps' else currency) for k,cs in concepts.items()}
        reported_scope=None
        if not fs['netIncomeAttributableToParent'] or not fs['ordinaryDilutedEps']:
            if is_us or continuing_scope or fs['netIncomeAttributableToParent'] or not fs['ordinaryDilutedEps'] or not fs['revenue']:continue
            if (period[0].month,period[0].day,period[1].month,period[1].day)!=(1,1,12,31) or period[0].year!=period[1].year:continue
            if reported_notes is None:
                from foreign_reported_share import reported_share_notes
                reported_notes=reported_share_notes(root,contexts,uri,end,currency)
            proof=reported_notes.get(period[1].year)
            total=values(period,('ProfitLoss',),currency)
            if not proof or not total or total['value']!=proof['netProfit'] or fs['ordinaryDilutedEps']['value']!=proof['reportedDilutedEps']:continue
            fs['consolidatedNetIncome']=total
            fs['issuerReportedDilutedEps']=fs['ordinaryDilutedEps'];fs['ordinaryDilutedEps']=None
            reported_scope=proof
        # RevenueFromContractsWithCustomers alone could be a subset. Require
        # exact total revenue identity GrossProfit = Revenue - CostOfSales
        # before treating that concept as consolidated revenue.
        rev,gp=fs['revenue'],fs['grossProfit']
        if rev and rev['concepts']==['RevenueFromContractsWithCustomers']:
            cost=values(period,('CostOfSales',),currency)
            if not gp or not cost or Decimal(str(rev['value']))-Decimal(str(cost['value']))!=Decimal(str(gp['value'])):fs['revenue']=None
        if is_us and rev and rev['concepts']==['RevenueFromContractWithCustomerExcludingAssessedTax']:
            cost=values(period,US_COST,currency)
            if not gp or not cost or Decimal(str(rev['value']))-Decimal(str(cost['value']))!=Decimal(str(gp['value'])):fs['revenue']=None
        entry={'start':str(period[0]),'end':str(period[1]),'fields':fs}
        if reported_scope is not None:entry['reportedShareProof']=reported_scope
        if continuing_scope:
            # Parent income/EPS remain issuer's explicitly reported full-period
            # concepts. Revenue, gross and operating income default to
            # continuing-operations basis under this statement-wide note.
            discontinued=values(period,('ProfitLossFromDiscontinuedOperations',),currency)
            continuing=values(period,('ProfitLossFromContinuingOperations',),currency)
            total=values(period,('ProfitLoss',),currency)
            matched=(discontinued is not None and discontinued['value']==0 and
                     continuing is not None and total is not None and continuing['value']==total['value'])
            entry['reportingScope']={'sourceText':continuing_scope,'revenueBasis':'continuing operations unless explicitly otherwise reported',
                                     'incomeEpsBasis':'issuer reported total parent income and ordinary diluted EPS',
                                     'continuingEqualsTotalIncome':matched}
        annual.append(entry)
        if len(annual)>=5:break
    if not annual or annual[0]['end']!=f['reportDate']:return None
    health={k:values((None,end),cs,currency) for k,cs in instant_concepts.items()}
    # Supplemental metrics are separate from the verified base field schema.
    # No currency conversions, no new source requests and no implicit debt.
    additional_tags={'costOfSales':('CostOfSales',),'totalNetIncome':('ProfitLoss',),
                     'noncontrollingNetIncome':('ProfitLossAttributableToNoncontrollingInterests',),
                     'ordinaryBasicEps':('BasicEarningsLossPerShare',)}
    balance_tags={'assets':('Assets',),'liabilities':('Liabilities',),'equity':('Equity',),
                  'noncontrollingInterests':('NoncontrollingInterests',),'noncurrentAssets':('NoncurrentAssets',),
                  'noncurrentLiabilities':('NoncurrentLiabilities',)}
    if is_us:
        additional_tags={'costOfSales':US_COST,'totalNetIncome':('ProfitLoss',),
                         'noncontrollingNetIncome':('NetIncomeLossAttributableToNoncontrollingInterest',),
                         'ordinaryBasicEps':('EarningsPerShareBasic',)}
        balance_tags={'assets':('Assets',),'liabilities':('Liabilities',),
                      'equity':('StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest',),
                      'noncontrollingInterests':('MinorityInterest',),'noncurrentAssets':('AssetsNoncurrent',),
                      'noncurrentLiabilities':('LiabilitiesNoncurrent',)}
    supplementary=[];comparative=[]
    def d(x):
        return Decimal(str(x['value'])) if x is not None else None
    def derived(v,unit,method,components):
        n=_json_num(v)
        return {'value':n,'unit':unit,'method':method,'components':components} if n is not None else None
    for year in annual:
        period=(day(year['start']),day(year['end']));base=year['fields']
        extra={k:values(period,cs,currency+'/share' if k=='ordinaryBasicEps' else currency) for k,cs in additional_tags.items()}
        tot,nci,parent=d(extra['totalNetIncome']),d(extra['noncontrollingNetIncome']),d(base['netIncomeAttributableToParent'])
        if None in (tot,nci,parent) or tot!=nci+parent:extra['totalNetIncome']=None;extra['noncontrollingNetIncome']=None
        rev,gross,cost=d(base['revenue']),d(base['grossProfit']),d(extra['costOfSales'])
        if None in (rev,gross,cost) or rev-cost!=gross:extra['costOfSales']=None
        amounts={};ocf,capex=d(base['ocf']),d(base['capex'])
        if ocf is not None and capex is not None and capex>=0:
            amounts['freeCashFlow']=derived(ocf-capex,currency,'Operating cash flow less purchases of property, plant and equipment; not a standardized IFRS measure' if not is_us else 'Operating cash flow less purchases of property, plant and equipment; not a standardized US GAAP measure',['ocf','capex'])
        if rev is not None and rev>0:
            for key,field,method in [('grossMargin','grossProfit','Reported gross profit divided by verified revenue'),
                                     ('operatingMargin','operatingIncome','Reported operating income divided by verified revenue'),
                                     ('parentNetMargin','netIncomeAttributableToParent','Parent-attributable reported net income divided by verified revenue')]:
                n=d(base[field])
                if n is not None and (key!='parentNetMargin' or not continuing_scope or year['reportingScope']['continuingEqualsTotalIncome']):amounts[key]=derived(n/rev*100,'%',method,[field,'revenue'])
            if extra['totalNetIncome'] is not None and (not continuing_scope or year['reportingScope']['continuingEqualsTotalIncome']):amounts['consolidatedNetMargin']=derived(d(extra['totalNetIncome'])/rev*100,'%','Total consolidated profit/loss divided by verified revenue',['totalNetIncome','revenue'])
            continuing_ocf=values(period,('CashFlowsFromUsedInOperatingActivitiesContinuingOperations',),currency) if continuing_scope else None
            if amounts.get('freeCashFlow') is not None and (not continuing_scope or (continuing_ocf is not None and d(continuing_ocf)==ocf and year['reportingScope']['continuingEqualsTotalIncome'])):amounts['freeCashFlowMargin']=derived(d(amounts['freeCashFlow'])/rev*100,'%','Calculated operating cash flow less PP&E purchases divided by verified revenue',['freeCashFlow','revenue'])
        supplementary.append({'start':year['start'],'end':year['end'],'reported':extra,'calculated':amounts})
        e=period[1];balance={k:values((None,e),cs,currency) for k,cs in {**instant_concepts,**balance_tags}.items()}
        a,l,eq=d(balance['assets']),d(balance['liabilities']),d(balance['equity'])
        # Only issue complete comparative balance if accounting identities
        # establish exact same consolidated scope from same annual instance.
        if None in (a,l,eq) or a!=l+eq:continue
        pe,nce=d(balance['equityAttributableToParent']),d(balance['noncontrollingInterests'])
        ca,na,cl,nl=d(balance['currentAssets']),d(balance['noncurrentAssets']),d(balance['currentLiabilities']),d(balance['noncurrentLiabilities'])
        if None in (pe,nce,ca,na,cl,nl) or pe+nce!=eq or ca+na!=a or cl+nl!=l:continue
        comparative.append({'end':year['end'],'reported':balance,'basis':'Verified same-instance consolidated assets = liabilities + equity, current/noncurrent and parent/NCI identities'})
    result={'status':'review-only','issuerCik':cik,'ticker':ticker,'accountingBasis':'issuer reported US GAAP' if is_us else 'issuer reported IFRS','currency':currency,
            'presentationCurrencyEvidence':cp,'filing':f,'sha256':sha(raw),'annual':annual,'health':health,'supplementalAnnual':supplementary,'comparativeBalance':comparative,
            'limits':'same-source historical annual comparatives only; no USD convenience translations, ADR conversion, derived P/E or TTM'}
    if is_us:result['ordinaryPerShareEvidence']={'basis':'issuer-reported ordinary share EPS, not ADR/ADS conversion','sourceText':ordinary_basis}
    if any(not p.casefold().startswith('presentation currency of the consolidated financial statements ') for p in cp):
        result['normalizedPresentationCurrencyEvidence']={'currency':currency,'scope':'explicit consolidated presentation currency','sourceTexts':cp}
    return result

_NUMWORDS={'one':1,'two':2,'three':3,'four':4,'five':5,'six':6,'seven':7,'eight':8,'nine':9,'ten':10,'twenty':20,'fifty':50,'hundred':100}
def ratio_evidence(raw,*,annual,submissions,cik,ticker,url,index_raw,asof):
    f=filing(submissions,cik=cik,ticker=ticker,url=url,forms={'20-F','40-F'},asof=asof)
    if not f or f['accession']!=annual['filing']['accession'] or annual['issuerCik']!=cik or annual['ticker']!=ticker:return None
    try:
        d=json.loads(index_raw)['directory']; names=[n['name'] for n in d['item']]
        if d['name']!=url.removeprefix('https://www.sec.gov').rsplit('/',1)[0] or len(names)!=len(set(names)) or f['filename'] not in names:return None
    except (TypeError,ValueError,KeyError):return None
    s=text(raw)
    if not s or not re.search(r'EX-2\.1\s+\d+\s+'+re.escape(f['filename'])+r'\s+EX-2\.1 Document\b',s,re.I):return None
    if not re.search(r'DESCRIPTION OF SECURITIES REGISTERED UNDER SECTION 12',s,re.I):return None
    e=day(f['reportDate'])
    date_text=e.strftime('%B')+' '+str(e.day)+', '+str(e.year)
    if not re.search(r'\bAs of '+re.escape(date_text)+r'\b',s,re.I):return None
    rows=list(re.finditer(r'\bAmerican Depositary Shares, each representing ([a-z]+)\s*\((\d+)\)\s*(Common|Ordinary) Shares\s+'+re.escape(ticker)+r'\s+The New York Stock Exchange\b',s,re.I))
    if len(rows)!=1:return None
    r=rows[0];ratio=_NUMWORDS.get(r[1].lower())
    if not ratio or ratio!=int(r[2]):return None
    # SEC filing must specifically identify its issuer and alias in the
    # securities description, rather than assume ticker implies issuer.
    issuer_name=submissions.get('name')
    if not isinstance(issuer_name,str):return None
    namekey=lambda x:re.sub(r'[^a-z0-9]','',x.casefold())
    # issuer display name may have Company/Co., Limited/Ltd. variants; do
    # not rely on abbreviation equality. Match exact leading full name
    # through unique lexical stem before terminal legal suffix.
    def stem(x):return namekey(re.sub(r'\b(?:company|co\.?|limited|ltd\.?|incorporated|inc\.?)\b','',x,flags=re.I))
    key=stem(issuer_name)
    m=re.search(r'As of '+re.escape(date_text)+r',\s*(.{1,200}?)\s*\([“"]([A-Za-z0-9._-]+)[”"]',s,re.I)
    if not m or len(key)<8 or key!=stem(m[1]):return None
    return {'issuerCik':cik,'ticker':ticker,'issuerAlias':m[2],'ordinarySharesPerADS':ratio,'asOf':str(e),
            'evidence':r.group(),'url':url,'sha256':sha(raw),'indexSha256':sha(index_raw),
            'basis':'explicit registered depositary-to-common/ordinary share ratio as of annual disclosure date only; not presumed current'}

def _amount(s,scale):
    try:v=Decimal(s.replace(',',''))*Decimal(scale)
    except (InvalidOperation,AttributeError):return None
    return _json_num(v) if v.is_finite() else None

def quarterly_release(raw,*,annual,ratio,submissions,cik,ticker,url,asof):
    f=filing(submissions,cik=cik,ticker=ticker,url=url,forms={'6-K'},asof=asof)
    if not f or not annual or not ratio or annual['issuerCik']!=cik or annual['ticker']!=ticker or ratio['issuerCik']!=cik or ratio['ticker']!=ticker:return None
    rec=submissions['filings']['recent']
    for typ,reported,fd in zip(rec.get('form',[]),rec.get('reportDate',[]),rec.get('filingDate',[])):
        date=day(fd)
        if typ=='6-K/A' and reported==f['reportDate'] and date and day(f['filed'])<=date<=asof:return None
    currency=annual['currency'];symbol=MONEY.get(currency)
    if not symbol:return None
    s=text(raw)
    if not s or not re.search(r'^EX-99\.1\s+\d+\s+'+re.escape(f['filename'])+r'\s+EX-99\.1 Document\b',s,re.I):return None
    alias=ratio['issuerAlias']
    if not re.search(r'\b'+re.escape(alias)+r'\s*\([^)]{0,150}\b(?:NYSE|NASDAQ):\s*'+re.escape(ticker)+r'\s*\)',s,re.I):return None
    # Require explicit completed-quarter issuer results and named accounting
    # basis. Keep issuer's basis distinct from IASB-IFRS annual statement.
    basis=list(re.finditer(r'All figures were prepared in accordance with ([A-Za-z -]{3,65}) on a consolidated basis\.',s,re.I))
    if len(basis)!=1 or not re.search(r'\b(?:TIFRS|IFRS|IFRS Accounting Standards)\b',basis[0][1],re.I):return None
    e=day(f['reportDate']);filed=day(f['filed'])
    date_text=e.strftime('%B')+' '+str(e.day)+', '+str(e.year)
    dateline=r'\b'+filed.strftime('%b')+r'\.?\s+'+str(filed.day)+r',\s+'+str(filed.year)+r'\s*--'
    full_dateline=r'\b'+filed.strftime('%B')+r'\s+'+str(filed.day)+r',\s+'+str(filed.year)+r'\s*--'
    if not re.search(dateline,s,re.I) and not re.search(full_dateline,s,re.I):return None
    money=re.escape(symbol);number=r'([\d,]+(?:\.\d+)?)'
    pat=(r'\btoday announced consolidated revenue of '+money+number+r'\s+(billion|million),\s*net income of '+money+number+
         r'\s+(billion|million),\s*and diluted earnings per share of '+money+number+r'\s*\(US\$'+number+
         r' per ADR unit\)\s*for the (first|second|third|fourth) quarter ended '+re.escape(date_text)+r'\b')
    matches=list(re.finditer(pat,s,re.I))
    if len(matches)!=1:return None
    g=matches[0];scale={'billion':1_000_000_000,'million':1_000_000}
    rev=_amount(g[1],scale[g[2].lower()]);inc=_amount(g[3],scale[g[4].lower()]);eps=_amount(g[5],1);adr=_amount(g[6],1)
    if any(v is None or v<=0 for v in (rev,inc,eps,adr)):return None
    return {'ticker':ticker,'issuerCik':cik,'reportDate':str(e),'fiscalQuarter':{'first':1,'second':2,'third':3,'fourth':4}[g[7].lower()],
            'filed':str(filed),'accountingBasis':basis[0][1],'currency':currency,'reportedRevenue':rev,'reportedNetIncome':inc,
            'ordinaryDilutedEps':{'value':eps,'unit':currency+'/ordinary share'},
            'reportedAdrDilutedEps':{'value':adr,'unit':'USD/ADR','basis':'issuer-reported translation; not calculated'},
            'source':url,'accession':f['accession'],'sha256':sha(raw),
            'reportedPrecision':{'revenue':g[1]+' '+g[2],'netIncome':g[3]+' '+g[4]},
            'limits':'Reported rounded release values; net income attribution not inferred. Quarter start, ADS ratio as of this quarter, actual P/E, and earnings time not inferred.'}

def quarterly_statement(raw,*,release,annual,submissions,cik,ticker,url,asof):
    """Narrow direct interim statement cross-check with exact revenue,
    parent-attributable earnings and native EPS. Requires explicit quarter
    columns/comparable prior period and release corroboration. No arbitrary
    fiscal-calendar extrapolation or conversion of ordinary EPS to ADR."""
    f=filing(submissions,cik=cik,ticker=ticker,url=url,forms={'6-K'},asof=asof)
    if not f or not annual or not release or annual['issuerCik']!=cik or release['issuerCik']!=cik or release['ticker']!=ticker or release['currency']!=annual['currency'] or f['reportDate']!=release['reportDate'] or f['filed']<release['filed']:return None
    s=text(raw)
    if not s or not re.search(r'^EX-99\.1\s+\d+\s+'+re.escape(f['filename'])+r'\s+EX-99\.1\b',s,re.I):return None
    # Exact verified currency declaration and issuer name from annual/submissions.
    currency=annual['currency'];symbol=MONEY.get(currency)
    names='|'.join(re.escape(x) for x,c in CURRENCIES.items() if c==currency)
    if not names or not symbol or not re.search(r'In Thousands of (?:'+names+r'),? Expressed',s,re.I) and not re.search(r'In Thousands of (?:'+names+r'),? Except Earnings Per Share',s,re.I):return None
    def normname(x):
        return re.sub(r'[^a-z0-9]','',re.sub(r'\b(?:company|co\.?|limited|ltd\.?|incorporated|inc\.?)\b','',x,flags=re.I).casefold())
    issuer_name=submissions.get('name','')
    # Only match legal name when spelled out in primary statement title.
    first=s[:2500]
    names_match=re.search(r'English Translation of Financial Statements Originally Issued in [A-Za-z]+\s+([A-Za-z ]{8,160}?)\s+(?:AND SUBSIDIARIES|AND ITS SUBSIDIARIES)',first,re.I)
    # SEC exhibit may include leading document label; normalize exact known
    # legal-name stem and require it in the disclosed statement title.
    if not names_match or len(normname(issuer_name))<8 or normname(issuer_name)!=normname(names_match[1]) or not re.search(r'\b(?:Taiwan-IFRS Accounting Standards|IFRS Accounting Standards)\b',s,re.I):return None
    end=day(f['reportDate'])
    try:prior=end.replace(year=end.year-1)
    except ValueError:return None
    month_day=end.strftime('%B')+' '+str(end.day)
    # Match explicit three-month current/comparative and nine-month current/
    # comparative tables. Other layouts remain unavailable, not guessed.
    head=r'For the Three Months Ended '+re.escape(month_day)+r'\s+For the Nine Months Ended '+re.escape(month_day)+r'\s+'+str(end.year)+r'\s+'+str(prior.year)+r'\s+'+str(end.year)+r'\s+'+str(prior.year)+r'\s+Amount\s*%\s*Amount\s*%\s*Amount\s*%\s*Amount\s*%\s*NET REVENUE'
    def one(p):
        found=list(re.finditer(p,s,re.I));return found[0] if len(found)==1 else None
    if not one(head):return None
    revenue=one(r'NET REVENUE\s*\([^)]*\)\s*\$?\s*([\d,]+)\s+100\s*\$?\s*([\d,]+)\s+100')
    parent=one(r'NET INCOME ATTRIBUTABLE TO\s*:\s*Shareholders of the parent\s*\$?\s*([\d,]+)\s+\d+\s*\$?\s*([\d,]+)')
    eps=one(r'EARNINGS PER SHARE\s*\('+re.escape(symbol)+r',\s*Note \d+\)\s*Basic earnings per share\s*\$?\s*[\d.]+\s*\$?\s*[\d.]+\s*\$?\s*[\d.]+\s*\$?\s*[\d.]+\s*Diluted earnings per share\s*\$?\s*([\d.]+)\s*\$?\s*([\d.]+)')
    if not all((revenue,parent,eps)):return None
    rv=[_amount(v,1000) for v in revenue.groups()];ni=[_amount(v,1000) for v in parent.groups()];ep=[_amount(v,1) for v in eps.groups()]
    if any(v is None or v<=0 for v in rv+ni+ep):return None
    if ep[0]!=release['ordinaryDilutedEps']['value']:return None
    # Round to the precision stated by the release, in native currency.
    for v,k in [(rv[0],'revenue'),(ni[0],'netIncome')]:
        p=release['reportedPrecision'][k]
        m=re.fullmatch(r'([\d,]+(?:\.\d+)?) (billion|million)',p)
        if not m:return None
        scale={'billion':1_000_000_000,'million':1_000_000}[m[2]]
        d=Decimal(m[1].replace(',','')); precision=Decimal(scale)*Decimal(10)**d.as_tuple().exponent
        if abs(Decimal(v)-d*scale)>precision/2:return None
    # Ratio based on explicit shares represented; never use it to fabricate
    # missing translated USD EPS.
    qty=one(r'total issued and outstanding ADSs were\s+([\d,]+)\s+thousand units,?\s+representing\s+([\d,]+)\s+thousand common shares')
    issued_ratio=None
    if qty:
        a,b=map(lambda x:_amount(x,1000),qty.groups())
        if type(a)==type(b)==int and a>0 and b%a==0:issued_ratio=b//a
    return {'ticker':ticker,'issuerCik':cik,'filed':f['filed'],'periodEnd':str(end),'currency':currency,'accountingBasis':'issuer interim IFRS statement',
            'current':{'end':str(end),'revenue':rv[0],'parentNetIncome':ni[0],'ordinaryDilutedEps':ep[0]},
            'priorSamePeriod':{'end':str(prior),'revenue':rv[1],'parentNetIncome':ni[1],'ordinaryDilutedEps':ep[1]},
            'issuedADSOrdinaryShareRatio':issued_ratio,'source':url,'sha256':sha(raw),'releaseSource':release['source'],
            'reportedAdrDilutedEps':release['reportedAdrDilutedEps']}
