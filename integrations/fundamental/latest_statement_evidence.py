"""Optional latest-quarter proof from the already validated SEC XBRL instance.

This is not a quarterly-series, TTM, valuation or health input. The caller
supplies the raw bytes and the exact root and namespaces parse_xbrl returned
from those bytes, official submissions, and the selected latest filing row.
This helper neither reparses XML nor fetches an instance or its labels.
"""
from datetime import date
from decimal import Decimal, InvalidOperation
import hashlib
import re

_I = "{http://www.xbrl.org/2003/instance}"
_DI = "{http://xbrl.org/2006/xbrldi}"
_NIL = "{http://www.w3.org/2001/XMLSchema-instance}nil"
_GAAP = re.compile(r"https?://fasb\.org/us-gaap/[0-9]{4}")
_DEI = re.compile(r"https?://xbrl\.sec\.gov/dei/[0-9]{4}")
_ACC = re.compile(r"[0-9]{10}-[0-9]{2}-[0-9]{6}")
_NAME = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]*\.htm")
_ID = re.compile(r"[A-Za-z_][A-Za-z0-9_.-]{0,127}")
_SYMBOL = re.compile(r"[A-Z][A-Z0-9-]{0,14}")
_PERIODIC = frozenset(("10-Q", "10-Q/A", "10-K", "10-K/A", "20-F", "20-F/A", "40-F", "40-F/A"))
_COMMON = re.compile(r"Common (?:Stock|Shares)(?:\s*,\s*(?:(?:par value )?\$\s*\d*\.?\d+(?: par value)?(?: per share)?|without par value|no par value))?", re.I)
_EQUITY = re.compile(r"\b(?:common|capital|ordinary) (?:stock|shares)\b", re.I)
_METADATA = {"DocumentType", "DocumentFiscalPeriodFocus", "DocumentPeriodEndDate", "EntityCentralIndexKey", "AmendmentFlag"}
_MAX = Decimal("9007199254740991")  # avoid lossy JavaScript integer JSON

def _date(s):
    try:
        d = date.fromisoformat(s)
        return d if d.isoformat() == s else None
    except (ValueError, TypeError):
        return None

def _symbol(s):
    return s.strip().upper().replace(".", "-") if isinstance(s, str) else ""

def _cik(text, cik):
    text = (text or "").strip()
    return bool(re.fullmatch(r"[0-9]{1,10}", text)) and int(text) == cik

def _qname(s, namespaces):
    if not isinstance(s, str):
        return None, None
    s = s.strip()
    p, colon, local = s.partition(":")
    if not colon:
        p, local = "", p
    uris = namespaces.get(p, ())
    return (next(iter(uris)), local) if len(uris) == 1 else (None, None)

def _latest_period(submissions, cik, ticker, latest, source_url, asof):
    if type(cik) is not int or not 1 <= cik <= 9999999999 or not _SYMBOL.fullmatch(ticker):
        return None
    if not isinstance(submissions, dict) or not isinstance(latest, dict) or type(asof) is not date:
        return None
    tickers = submissions.get("tickers")
    if not _cik(str(submissions.get("cik")), cik) or not isinstance(tickers, list) or ticker not in {_symbol(s) for s in tickers}:
        return None
    chosen = tuple(latest.get(k) for k in ("form", "accession", "date", "reportDate", "doc"))
    form, accession, filed, report_end, doc = chosen
    if form != "10-Q" or not isinstance(accession, str) or not _ACC.fullmatch(accession) or not isinstance(doc, str) or not _NAME.fullmatch(doc):
        return None
    end, filing = _date(report_end), _date(filed)
    if not end or not filing or not end <= filing <= asof:
        return None
    if source_url != f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-', '')}/{doc[:-4]}_htm.xml":
        return None
    filings = submissions.get("filings")
    recent = filings.get("recent") if isinstance(filings, dict) else None
    if not isinstance(recent, dict):
        return None
    columns = [recent.get(k) for k in ("form", "accessionNumber", "filingDate", "reportDate", "primaryDocument")]
    if any(not isinstance(c, list) for c in columns) or len({len(c) for c in columns}) != 1:
        return None
    witnesses = 0
    for row in zip(*columns):
        if not isinstance(row[0], str) or row[0] not in _PERIODIC:
            continue
        day = _date(row[2])
        end_date = _date(row[3])
        if not day or not end_date or end_date > day:
            return None
        if day > asof:
            continue
        if row == chosen:
            witnesses += 1
        # An original + amendment / duplicate on the same or a newer date is
        # ambiguous. An apparently later report period is never ignored either.
        elif day >= filing or end_date >= end:
            return None
    return end if witnesses == 1 else None

def _scope(node, cik, report_end):
    # No scenarios or implicit additional children. Permit only a strictly
    # defined class member for cover facts; not for statement numerics.
    if [x.tag for x in node] != [_I+"entity", _I+"period"]:
        return None, None
    entity, period = node
    if len(entity) not in (1, 2):
        return None, None
    ident = entity[0]
    if ident.tag != _I+"identifier" or len(ident) or ident.get("scheme") != "http://www.sec.gov/CIK" or not _cik(ident.text, cik):
        return None, None
    if [x.tag for x in period] == [_I+"startDate", _I+"endDate"]:
        if any(len(x) for x in period) or period[1].text != report_end:
            return None, None
        start = _date(period[0].text)
        if not start:
            return None, None
    elif [x.tag for x in period] == [_I+"instant"] and not len(period[0]) and period[0].text == report_end:
        start = None
    else:
        return None, None
    return start, entity[1] if len(entity) == 2 else False

def _unit(node, namespaces):
    if len(node) != 1:
        return None
    element = node[0]
    def measure(n, uri, local):
        return n.tag == _I+"measure" and not len(n) and _qname(n.text, namespaces) == (uri, local)
    usd = "http://www.xbrl.org/2003/iso4217"
    xbrl = "http://www.xbrl.org/2003/instance"
    if measure(element, usd, "USD"):
        return "USD"
    if element.tag == _I+"divide" and [n.tag for n in element] == [_I+"unitNumerator", _I+"unitDenominator"]:
        num, den = element
        if len(num) == len(den) == 1 and measure(num[0], usd, "USD") and measure(den[0], xbrl, "shares"):
            return "USD/shares"
    return None

def _member(segment, namespaces):
    if segment is False:
        return "dimensionless"
    if segment.tag != _I+"segment" or len(segment) != 1 or segment[0].tag != _DI+"explicitMember" or len(segment[0]):
        return None
    axis_uri, axis = _qname(segment[0].get("dimension"), namespaces)
    member_uri, member = _qname(segment[0].text, namespaces)
    if axis == "StatementClassOfStockAxis" and axis_uri and _GAAP.fullmatch(axis_uri) and member_uri:
        return "standard_common" if axis_uri == member_uri and member == "CommonStockMember" else "other_class"
    return None

def _prepare_latest_scope(raw, root, namespaces, *, submissions, ticker, cik, latest, source_url, asof):
    """Shared strict eligibility + scope/unit scan; request-local only, no cache.
    Both receipt extractors previously performed these identical checks.
    """
    ticker = _symbol(ticker)
    if not isinstance(raw, bytes) or len(raw) > 12_000_000 or getattr(root, "tag", None) != _I+"xbrl" or not isinstance(namespaces, dict):
        return None
    end = _latest_period(submissions, cik, ticker, latest, source_url, asof)
    if not end:
        return None
    report_end = end.isoformat()
    scopes, units, seen = {}, {}, set()
    for node in root:
        if node.tag not in (_I+"context", _I+"unit"):
            continue
        n = node.get("id", "")
        if not _ID.fullmatch(n) or n in seen:
            return None
        seen.add(n)
        if node.tag == _I+"context":
            start, segment = _scope(node, cik, report_end)
            if segment is not None:
                scopes[n] = (start, _member(segment, namespaces))
        else:
            units[n] = _unit(node, namespaces)
    return ticker, end, scopes, units


def extract_latest_statement_evidence(raw, root, namespaces, *, submissions, ticker, cik, latest, source_url, asof):
    """Return supplemental source receipts for all three fields or None.

    Rev is the exact GAAP consolidated total (or utility operating revenue),
    income is specifically NetIncomeLoss attributable to parent, and diluted
    EPS is a disclosed USD per share fact; none may be synthesized. Supports
    plain domestic common equity only; foreign, debt, ADR and multi-class
    per-share claims intentionally aren't inferred.
    """
    prepared = _prepare_latest_scope(raw, root, namespaces, submissions=submissions, ticker=ticker, cik=cik, latest=latest, source_url=source_url, asof=asof)
    if prepared is None:
        return None
    return _extract_latest_statement_prepared(raw, root, prepared, submissions=submissions, cik=cik, latest=latest, source_url=source_url)


def _extract_latest_statement_prepared(raw, root, prepared, *, submissions, cik, latest, source_url):
    # Private same-request inputs: created solely by _prepare_latest_scope.
    ticker, end, scopes, units = prepared
    report_end = end.isoformat()
    meta, cover = {}, {}
    quarterly = {}
    fields = {"EarningsPerShareDiluted": ("dilutedEps", "USD/shares"), "NetIncomeLoss": ("netIncome", "USD"), "Revenues": ("revenue", "USD")}
    sic = submissions.get("sic")
    if type(sic) is int and 4900 <= sic <= 4999 or isinstance(sic, str) and re.fullmatch(r"49[0-9]{2}", sic):
        fields["RegulatedAndUnregulatedOperatingRevenue"] = ("revenue", "USD")
    starts = set()
    taxonomies = {}
    for node in root:
        if not isinstance(node.tag, str) or not node.tag.startswith("{"):
            continue
        uri, _, local = node.tag[1:].partition("}")
        ctx = node.get("contextRef")
        if ctx not in scopes:
            continue
        start, member = scopes[ctx]
        if _DEI.fullmatch(uri):
            if not isinstance(node.text, str) or len(node) or node.get(_NIL) in ("true", "1"):
                continue
            value = " ".join(node.text.split())
            if member == "dimensionless" and local in _METADATA:
                meta.setdefault(ctx, {}).setdefault(local, set()).add(value)
            elif local in ("TradingSymbol", "Security12bTitle"):
                cover.setdefault(ctx, {}).setdefault(local, set()).add(value)
            continue
        if local not in fields or not _GAAP.fullmatch(uri) or not start or not 70 <= (end-start).days+1 <= 110:
            continue
        field, expected_unit = fields[local]
        if member == "other_class" and field == "dilutedEps":
            return None
        if member != "dimensionless":
            continue
        starts.add(start)
        unit = units.get(node.get("unitRef"))
        decimals = node.get("decimals", "")
        val, fact_id = (node.text or "").strip(), node.get("id", "")
        if unit != expected_unit or len(node) or node.get(_NIL) in ("true", "1") or node.get("precision") is not None or not re.fullmatch(r"INF|-?[0-9]{1,2}", decimals) or not _ID.fullmatch(fact_id):
            return None
        if not re.fullmatch(r"[+-]?(?:[0-9]{1,24}(?:\.[0-9]{1,12})?|\.[0-9]{1,12})", val):
            return None
        try:
            value = Decimal(val)
        except InvalidOperation:
            return None
        if not value.is_finite() or abs(value) > _MAX or (unit == "USD" and value != value.to_integral_value()) or (field == "revenue" and value < 0):
            return None
        taxonomies.setdefault(local, set()).add(uri)
        quarterly.setdefault(field, set()).add((value, local, unit, decimals, ctx, fact_id))
    if len(starts) != 1 or set(quarterly) != {"revenue", "netIncome", "dilutedEps"} or any(len(uris) != 1 for uris in taxonomies.values()):
        return None
    # Require one complete, dimensionless filing document proof; repeated same
    # facts inside that proof are on a common authoritative cover context.
    if len(meta) != 1:
        return None
    head = next(iter(meta.values()))
    if set(head) != _METADATA or any(len(values) != 1 for values in head.values()):
        return None
    head = {k: next(iter(v)) for k, v in head.items()}
    if head["DocumentType"] != "10-Q" or head["DocumentFiscalPeriodFocus"] not in ("Q1", "Q2", "Q3") or head["DocumentPeriodEndDate"] != report_end or head["AmendmentFlag"] not in ("false", "0") or not _cik(head["EntityCentralIndexKey"], cik):
        return None
    # Reject more than one common-class title even when a title has no trading
    # symbol; non-common securities beside one registered common are allowed.
    common = [(ctx, data["Security12bTitle"]) for ctx, data in cover.items() if any(_EQUITY.search(t) for t in data.get("Security12bTitle", ()))]
    if len(common) != 1:
        return None
    security_ctx, titles = common[0]
    if len(titles) != 1 or not _COMMON.fullmatch(next(iter(titles))) or scopes[security_ctx][1] not in ("dimensionless", "standard_common") or {_symbol(s) for s in cover[security_ctx].get("TradingSymbol", set())} != {ticker}:
        return None
    result = {}
    for field, matches in quarterly.items():
        if len({r[0] for r in matches}) != 1:
            return None
        # Prefer canonical revenue tag when equivalent, then most precise
        # duplicate; all accepted numeric duplicates must agree exactly.
        value, tag, unit, decimals, ctx, fact_id = min(matches, key=lambda r:(r[1] != "Revenues",r[1],-int(r[3]) if r[3] != "INF" else -100,r[4],r[5]))
        result[field] = {"value":int(value) if value == value.to_integral_value() else float(value),
                         "tag":tag,"unit":unit,"decimals":decimals,"contextRef":ctx,"factId":fact_id}
    return {"method":"exact_consolidated_latest_filing_quarter","status":"supplemental_not_merged",
            "form":"10-Q","issuerCik":cik,"ticker":ticker,"fiscalPeriod":head["DocumentFiscalPeriodFocus"],
            "start":next(iter(starts)).isoformat(),"end":report_end,"filed":latest["date"],"accession":latest["accession"],
            "source":source_url,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"fields":result}
