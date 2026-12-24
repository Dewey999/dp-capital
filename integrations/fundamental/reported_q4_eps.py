"""Optional filing-route Q4 reported EPS helper.

No network by import; caller supplies existing authenticated SEC transport and
SEC-only cache. Client must explicitly request q4End only after core response.
Never writes/overrides core results. No ticker-specific values or filenames.
"""
import datetime as dt
import hashlib,json
from html.parser import HTMLParser
from urllib.parse import urlsplit
from exhibit_discovery import official_exhibit_url,parse_primary_anchors,ACC,NAME
from q4_exhibit_validation import direct_table_eps
from reported_quarter_financials import direct_reported_financials,ContextTables

class PrimaryCIK(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.active=False; self.buf=[]; self.values=[]
    def handle_starttag(self,tag,attrs):
        if tag=="ix:nonnumeric" and dict(attrs).get("name","").lower()=="dei:entitycentralindexkey":
            self.active=True;self.buf=[]
    def handle_data(self,value):
        if self.active:self.buf.append(value)
    def handle_endtag(self,tag):
        if tag=="ix:nonnumeric" and self.active:
            raw="".join(self.buf).strip();self.active=False
            if not raw.isdecimal(): self.values.append(None)
            else:self.values.append(int(raw))

def match_primary_cik(raw,cik):
    if not isinstance(raw,bytes) or len(raw)>3_000_000:return False
    parser=PrimaryCIK()
    try:parser.feed(raw.decode("utf-8",errors="replace"))
    except (UnicodeError,ValueError):return False
    return bool(parser.values) and set(parser.values)=={cik}

def date(value):
    try:return dt.date.fromisoformat(value)
    except (TypeError,ValueError):return None

def latest_annual(submissions,cik,asof):
    if not isinstance(submissions,dict) or str(submissions.get("cik","")).lstrip("0")!=str(cik):return None
    rec=submissions.get("filings",{}).get("recent",{})
    rows=[]
    for form,acc,report,filed in zip(*(rec.get(k,[]) for k in ("form","accessionNumber","reportDate","filingDate"))):
        end=date(report);day=date(filed)
        # Original annual report, not amended Part III filing or S-1.
        if form!="10-K" or not isinstance(acc,str) or not ACC.fullmatch(acc) or not end or not day or not end<=day<=asof:continue
        rows.append((end,day,acc))
    if not rows:return None
    newest=max(r[0] for r in rows)
    return min((r for r in rows if r[0]==newest),key=lambda r:r[1])

def relevant_earnings(submissions,annual,asof):
    end,annual_filed,_=annual;rec=submissions.get("filings",{}).get("recent",{})
    out=[]
    for form,acc,filed,primary,items in zip(*(rec.get(k,[]) for k in ("form","accessionNumber","filingDate","primaryDocument","items"))):
        day=date(filed)
        if form not in ("8-K","8-K/A") or not day or not 0<(day-end).days<=120 or day>asof:continue
        if not isinstance(acc,str) or not ACC.fullmatch(acc) or not isinstance(primary,str) or not NAME.fullmatch(primary) or primary in (".",".."):continue
        if not isinstance(items,str) or "2.02" not in {x.strip() for x in items.split(",")}:continue
        out.append((abs((annual_filed-day).days),day,acc,primary))
    # Economic release nearest original 10-K filed date usually corresponds to
    # same fiscal period; strict exhibit parser independently verifies quarter.
    return sorted(set(out),key=lambda r:(r[0],-r[1].toordinal(),r[2]))[:2]

def amendment_warnings(submissions,annual,eligible,asof):
    end,annual_filed,_=annual
    rec=submissions.get("filings",{}).get("recent",{})
    candidate_accessions={r[2] for r in eligible}
    rows=list(zip(*(rec.get(k,[]) for k in ("form","accessionNumber","reportDate","filingDate","items"))))
    candidate_report_dates={report for form,acc,report,filed,items in rows if acc in candidate_accessions and form=="8-K"}
    candidate_filing_dates={r[1] for r in eligible}
    annual_amended=False;earnings_amended=False
    for form,acc,report,filed,items in rows:
        filed_day=date(filed);report_day=date(report)
        if not filed_day or filed_day>asof:continue
        if form=="10-K/A" and report_day==end and filed_day>=annual_filed:
            annual_amended=True
        if form=="8-K/A" and isinstance(items,str) and "2.02" in {x.strip() for x in items.split(",")}:
            # Same report-date amendments may revise the earnings release. If
            # the amendment lacks a reliable report date but falls in the
            # candidate fiscal window, also fail closed rather than choose.
            if (report in candidate_report_dates or (not report_day and
                    0<(filed_day-end).days<=120) or acc in candidate_accessions):
                earnings_amended=True
    return annual_amended,earnings_amended

def _q4_cache_context(core, class_evidence, submissions, ticker, requested):
    """Fingerprint only cached public evidence that can change Q4 eligibility.

    An earlier no-proof result must not suppress a later verified selected
    class or common-basis receipt. Same proof context still deduplicates and
    caches all current negative/positive results; this never requests data.
    """
    def projection(key):
        if not isinstance(core,dict) or not isinstance(core.get(key),list):return None
        rows=[]
        for r in core[key]:
            if not isinstance(r,dict):continue
            end=date(r.get("end"))
            if not end:continue
            age=(requested-end).days
            # The current/prior fiscal years can contribute to loaded-exhibit
            # annual, quarterly and cash-flow corroboration. Exclude later
            # periods and unrelated fields; preserve field missingness and
            # exact provenance (including comparative/derived basis).
            if key=="annual" and age!=0 and not 350<=age<=380:continue
            if key=="quarterly" and not 0<=age<=780:continue
            fields=("start","end","filed","accession","revenue","netIncome","dilutedEps","ocf","capex","fcf")
            part={k:r[k] for k in fields if k in r}
            provenance=r.get("provenance")
            if isinstance(provenance,dict):
                part["proof"]={k:provenance[k] for k in fields[4:] if k in provenance}
            rows.append(part)
        return rows
    core_scope=None
    if isinstance(core,dict):
        profile=core.get("profile")
        core_scope={"ticker":core.get("ticker"),"identity":core.get("identityVerified"),
                    "partial":core.get("partial"),"standard":profile.get("accountingStandard") if isinstance(profile,dict) else None,
                    "revenueBasis":profile.get("revenueBasis") if isinstance(profile,dict) else None,
                    "annual":projection("annual"),"quarterly":projection("quarterly")}
    payload={"ticker":ticker,"core":core_scope,"class":class_evidence,
             "issuerName":submissions.get("name"),"issuerTickers":submissions.get("tickers")}
    try:
        raw=json.dumps(payload,sort_keys=True,separators=(",",":"),ensure_ascii=False,allow_nan=False).encode("utf-8")
        if len(raw)>128_000:return None
        return hashlib.sha256(raw).hexdigest()
    except (TypeError,ValueError,OverflowError):return None

def recover_reported_q4(submissions,cik,q4_end,fetch_bytes,asof=None,*,cache_get=None,core_evidence=None,ticker=None,class_evidence=None):
    """Return independent filing-derived facts and partial status.

    fetch_bytes(path) is existing SEC only governor/transport. cache_get is the
    existing SEC compact result cache (key,ttl,load,cache_if=...). At most two
    primary candidates and one exhibit each, stops first verified exact result.
    Any network error stops rather than automatic retry/fan-out. Empty normal
    result can be cached 30min; transient failures are not retained. Only the
    official original latest 10-K period can be requested.
    """
    asof=asof or dt.datetime.now(dt.timezone.utc).date()
    out={"reportedQuarterlyEps":[],"reportedQuarterlyFinancials":[],"partial":False,"limitations":[]}
    if q4_end is None:return out
    requested=date(q4_end); annual=latest_annual(submissions,cik,asof)
    if not annual or not requested or annual[0]!=requested:
        out["limitations"].append("Requested period is not the latest original SEC annual fiscal year end.")
        return out
    eligible=relevant_earnings(submissions,annual,asof)
    # An independently identified prior original annual report establishes the
    # exact preceding fiscal year end. Only then attempt same-exhibit EPS.
    previous=set()
    rec=submissions.get("filings",{}).get("recent",{})
    for form,report,filed in zip(*(rec.get(k,[]) for k in ("form","reportDate","filingDate"))):
        d=date(report);f=date(filed)
        if form=="10-K" and d and f and d<=f<=asof and 350<=(requested-d).days<=380:
            previous.add(d)
    prior_end=next(iter(previous)) if len(previous)==1 else None
    annual_amended,earnings_amended=amendment_warnings(submissions,annual,eligible,asof)
    if annual_amended:
        out["limitations"].append("Annual report was subsequently amended; EPS is reported in the original earnings exhibit, not independently restatement-adjusted.")
    if earnings_amended:
        out["limitations"].append("Potential earnings-release amendment; original exhibit EPS withheld pending review.")
        return out
    eligible=[r for r in eligible if r[2] not in {a for f,a in zip(submissions["filings"]["recent"].get("form",[]),submissions["filings"]["recent"].get("accessionNumber",[])) if f=="8-K/A"}]
    context=_q4_cache_context(core_evidence,class_evidence,submissions,ticker,requested) if cache_get else None
    issuer_note_conflict=False
    for _,filed,accession,primary in eligible:
        prefix=f"/Archives/edgar/data/{cik}/{accession.replace('-','')}/"
        def load():
            raw=fetch_bytes(prefix+primary)
            if not match_primary_cik(raw,cik):return {"reason":"Unverified issuer on primary 8-K."}
            anchors=parse_primary_anchors(raw)
            url=official_exhibit_url(raw,cik,accession,primary,_parsed=anchors)
            descriptive_99_pair=None
            if not url and core_evidence is not None and ticker:
                # Explicit Exhibit 99 (not 99.1) only when original compact
                # annual and both existing missing-quarter proofs qualify.
                # Do not add requests to noneligible/missing core cases.
                from historical_q4_evidence import compact_annual_pair
                from exhibit99_review import official_exhibit99_url
                pair=compact_annual_pair(core_evidence,submissions,cik=cik,ticker=ticker,end=requested,asof=asof)
                if pair:
                    url=official_exhibit99_url(raw,cik,accession,primary,_parsed=anchors)
                    if not url:
                        url=official_exhibit99_url(raw,cik,accession,primary,_parsed=anchors,allow_three_twelve=True)
                        if url:descriptive_99_pair=pair
            if not url:return {"reason":"No unique same-accession financial earnings exhibit."}
            path=urlsplit(url).path
            if not path.startswith(prefix):return {"reason":"Exhibit scope mismatch."}
            exhibit=fetch_bytes(path)
            # Reuse the same read-only table/context parse for exact current
            # and comparative EPS plus financial proof. Standalone parser
            # entry points retain original behavior; slide fallback unchanged.
            parsed=None
            if isinstance(exhibit,bytes) and len(exhibit)<=12_000_000:
                parsed=ContextTables()
                try:parsed.feed(exhibit.decode("utf-8",errors="replace"))
                except (UnicodeError,ValueError):parsed=None
            value=direct_table_eps(exhibit,requested,_parsed=parsed)
            if descriptive_99_pair is not None:
                # Newly accepted descriptive Exhibit 99 is source-specific.
                # Both directly reported annual diluted EPS must corroborate
                # the exact original 10-K pair before either quarter is used.
                from decimal import Decimal
                _,previous,annual_values=descriptive_99_pair
                current_annual=direct_table_eps(exhibit,requested,_parsed=parsed,annual=True)
                prior_annual=direct_table_eps(exhibit,previous,_parsed=parsed,annual=True)
                prior_quarter=direct_table_eps(exhibit,previous,_parsed=parsed)
                if (annual_amended or earnings_amended or prior_end!=previous or value is None or prior_quarter is None or
                    current_annual is None or prior_annual is None or
                    Decimal(str(current_annual))!=annual_values[requested] or Decimal(str(prior_annual))!=annual_values[previous]):
                    return {"reason":"Descriptive Exhibit 99 lacked matching audited annual and comparative reported EPS; withheld."}
            common_share_pair=None
            if value is None and core_evidence is not None and ticker and not annual_amended and not earnings_amended:
                # Exact reported "per common share" row, only with both direct
                # fiscal quarter and both audited annual EPS values validated in
                # the same original release. Never treats FFO/AFFO as earnings.
                from historical_q4_evidence import compact_annual_pair
                from decimal import Decimal
                pair=compact_annual_pair(core_evidence,submissions,cik=cik,ticker=ticker,end=requested,asof=asof)
                if pair and pair[1]==prior_end:
                    _,previous,av=pair
                    cq=direct_table_eps(exhibit,requested,_parsed=parsed,allow_common_share=True)
                    pq=direct_table_eps(exhibit,previous,_parsed=parsed,allow_common_share=True)
                    ca=direct_table_eps(exhibit,requested,_parsed=parsed,annual=True,allow_common_share=True)
                    pa=direct_table_eps(exhibit,previous,_parsed=parsed,annual=True,allow_common_share=True)
                    if None not in (cq,pq,ca,pa) and Decimal(str(ca))==av[requested] and Decimal(str(pa))==av[previous]:
                        value=cq;common_share_pair=(pq,ca,pa)
            financial=None if annual_amended else direct_reported_financials(exhibit,requested,submissions.get("name"),_parsed=parsed)
            common={"end":requested.isoformat(),"method":"reported_earnings_exhibit","url":url,
                    "filed":filed.isoformat(),"accession":accession,"primaryUrl":"https://www.sec.gov"+prefix+primary,
                    "annualAccession":annual[2],"issuerCik":cik}
            if financial:
                financial={**financial,**common}
            issuer_note=None
            if core_evidence is not None and ticker and not annual_amended:
                from issuer_fcf_reconciliation import loaded_q4_issuer_fcf_note
                try:
                    issuer_note=loaded_q4_issuer_fcf_note(primary=raw,exhibit=exhibit,submissions=submissions,core=core_evidence,
                        cik=cik,ticker=ticker,end=requested,asof=asof,accession=accession,primary_name=primary,exhibit_url=url,
                        _parsed=parsed,_primary_anchors=anchors)
                except (ValueError,TypeError,ArithmeticError,AttributeError):issuer_note=None
            def attach_note(result):
                if issuer_note is not None:result["issuerFcfNote"]=issuer_note
                return result
            if value is None:
                # Same already-loaded exhibit only. Compact annual proof must
                # be available and from the exact same original 10-K; never
                # fetch CompanyFacts or another source for this fallback.
                if core_evidence is not None and ticker:
                    from historical_q4_evidence import prove_loaded_q4
                    try:
                        fallback=prove_loaded_q4(primary=raw,exhibit=exhibit,submissions=submissions,core=core_evidence,
                            cik=cik,ticker=ticker,end=requested,asof=asof,accession=accession,primary_name=primary,exhibit_url=url,_primary_anchors=anchors,_exhibit_tables=parsed)
                    except (ValueError,TypeError,ArithmeticError,AttributeError):fallback=None
                    if fallback:return attach_note({"historicalCommonBasis":fallback,"financial":financial,"reason":"No direct generic EPS; separately verified issuer common EPS"})
                    if class_evidence is not None:
                        from class_annual_q4 import prove_loaded_class_q4
                        try:class_q4=prove_loaded_class_q4(raw,exhibit,submissions,core_evidence,class_evidence,cik=cik,ticker=ticker,end=requested,asof=asof,accession=accession,primary_name=primary,exhibit_url=url,_primary_anchors=anchors)
                        except (ValueError,TypeError,AttributeError,ArithmeticError):class_q4=None
                        if class_q4:return attach_note({"historicalSelectedClass":class_q4,"financial":financial,"reason":"No direct generic EPS; separately verified selected class EPS"})
                return attach_note({"reason":"No unambiguous reported GAAP diluted EPS for exact fiscal period.","financial":financial})
            evidence={**common,"value":value,"financial":financial}
            if descriptive_99_pair is not None:
                evidence["annualCrossCheck"]={"current":float(current_annual),"prior":float(prior_annual),"annualAccession":annual[2]}
                evidence["displayScope"]="Reported GAAP diluted earnings per share on exact same-exhibit quarter and audited annual corroboration; not a valuation input."
            if common_share_pair is not None:
                pq,ca,pa=common_share_pair
                # Reuse the existing narrowly scoped common-stock receipt and
                # cache-time annual proof revalidation. Never imply a verified
                # selected security class or a generic valuation input.
                scoped={**common,"value":value,"ticker":ticker,"currency":"USD/share",
                    "method":"reported_earnings_exhibit_common_basis","reviewOnlyNoValuation":True,
                    "displayScope":"Issuer-reported common-stock diluted EPS; selected security class not independently established. Same-exhibit comparative may reflect recast.",
                    "proofMethod":"Reported GAAP diluted earnings per common share; same-exhibit quarters cross-checked to both audited annual EPS.",
                    "annualCrossCheck":{"current":ca,"prior":pa,"annualAccession":annual[2]},
                    "priorComparable":{"end":prior_end.isoformat(),"value":pq,"method":"same_reported_earnings_exhibit",
                        "url":url,"filed":filed.isoformat(),"accession":accession,"basis":"same-release historical comparative; may be recast"}}
                return attach_note({"historicalCommonBasis":scoped,"financial":financial,"reason":"No direct generic EPS; same-release common EPS with original annual proof"})
            if prior_end:
                prior=direct_table_eps(exhibit,prior_end,_parsed=parsed)
                if prior is not None:
                    evidence["priorComparable"]={"end":prior_end.isoformat(),"value":prior,
                        "method":"same_reported_earnings_exhibit","url":url,"filed":filed.isoformat(),"accession":accession}
            return attach_note(evidence)
        try:
            key=("sec-reported-q4-eps-financial-v6",cik,ticker,annual[2],accession,primary,filed.isoformat(),requested.isoformat(),
                 prior_end.isoformat() if prior_end else None,annual_amended,context)
            result=cache_get(key,1800,load) if cache_get and context is not None else load()
        except (RuntimeError,OSError,ValueError,TypeError):
            out["partial"]=True;out["limitations"].append("SEC Q4 exhibit unavailable; retry manually later.")
            return out
        # Do not mutate cached result and preserve approved EPS behavior. A
        # candidate with financial-only evidence still lets the old EPS search
        # consider the second existing bounded primary if necessary.
        financial=result.get("financial")
        if financial:
            if not out["reportedQuarterlyFinancials"]:
                out["reportedQuarterlyFinancials"].append(financial)
            elif out["reportedQuarterlyFinancials"][0]!=financial:
                out["reportedQuarterlyFinancials"]=[]
                out["limitations"].append("Multiple earnings exhibits supplied conflicting or distinct financial evidence; withheld.")
        note=result.get("issuerFcfNote")
        if note is not None and core_evidence is not None and ticker and not issuer_note_conflict:
            from issuer_fcf_reconciliation import cached_q4_fcf_valid
            try:valid_note=cached_q4_fcf_valid(note,core_evidence,submissions,cik=cik,ticker=ticker,end=requested,asof=asof)
            except (ValueError,TypeError,ArithmeticError,AttributeError):valid_note=False
            if valid_note:
                prior_notes=out.get("reportedQuarterlyIssuerFcf",[])
                if not prior_notes:out["reportedQuarterlyIssuerFcf"]=[note]
                elif prior_notes[0]!=note:
                    out.pop("reportedQuarterlyIssuerFcf",None)
                    issuer_note_conflict=True
                    out["limitations"].append("Multiple earnings exhibits supplied distinct issuer FCF evidence; withheld.")
        if "value" in result:
            out["reportedQuarterlyEps"].append({k:v for k,v in result.items() if k not in ("financial","issuerFcfNote")})
            return out
        if result.get("historicalCommonBasis") and core_evidence is not None and ticker:
            from historical_q4_evidence import cached_proof_valid
            if cached_proof_valid(result["historicalCommonBasis"],core_evidence,submissions,cik=cik,ticker=ticker,end=requested,asof=asof):
                out["reportedQuarterlyEps"].append(result["historicalCommonBasis"])
                return out
        if result.get("historicalSelectedClass") and core_evidence is not None and class_evidence is not None and ticker:
            from class_annual_q4 import cached_class_valid
            if cached_class_valid(result["historicalSelectedClass"],core_evidence,class_evidence,submissions,cik=cik,ticker=ticker,end=requested,asof=asof):
                out["reportedQuarterlyEps"].append(result["historicalSelectedClass"])
                return out
        out["limitations"].append(result["reason"])
    return out

def recover_q4_eps(submissions,ticker,cik,q4End,fetch_bytes,asof=None,*,cache_get=None,core_evidence=None,class_evidence=None):
    """Filing-route contract; ticker is the already-validated selected symbol."""
    result=recover_reported_q4(submissions,cik,q4End,fetch_bytes,asof,cache_get=cache_get,core_evidence=core_evidence,ticker=ticker,class_evidence=class_evidence)
    return {"ticker":ticker,**result}
