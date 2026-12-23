"""No network. Fixtures exercise the same bytes/tree contract as the filing route."""
import copy
from datetime import date
import hashlib
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

from filing_extract import parse_xbrl
from latest_statement_evidence import extract_latest_statement_evidence

XML='''<xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance"
 xmlns:dei="http://xbrl.sec.gov/dei/2026" xmlns:g="http://fasb.org/us-gaap/2026"
 xmlns:c="http://www.xbrl.org/2003/iso4217" xmlns:d="http://xbrl.org/2006/xbrldi"
 xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
 $CONTEXTS
 <xbrli:unit id="usd"><xbrli:measure>c:USD</xbrli:measure></xbrli:unit>
 <xbrli:unit id="per"><xbrli:divide><xbrli:unitNumerator><xbrli:measure>c:USD</xbrli:measure></xbrli:unitNumerator><xbrli:unitDenominator><xbrli:measure>xbrli:shares</xbrli:measure></xbrli:unitDenominator></xbrli:divide></xbrli:unit>
 <dei:DocumentType contextRef="header">10-Q</dei:DocumentType>
 <dei:DocumentFiscalPeriodFocus contextRef="header">Q3</dei:DocumentFiscalPeriodFocus>
 <dei:DocumentPeriodEndDate contextRef="header">2026-09-30</dei:DocumentPeriodEndDate>
 <dei:EntityCentralIndexKey contextRef="header">0000000123</dei:EntityCentralIndexKey>
 <dei:AmendmentFlag contextRef="header">false</dei:AmendmentFlag>
 <dei:Security12bTitle contextRef="cover">Common Stock, $0.01 par value</dei:Security12bTitle>
 <dei:TradingSymbol contextRef="cover">ABC</dei:TradingSymbol>
 <g:Revenues contextRef="q" id="r" unitRef="usd" decimals="-3">2387518000</g:Revenues>
 <g:NetIncomeLoss contextRef="q" id="net" unitRef="usd" decimals="-3">817103000</g:NetIncomeLoss>
 <g:NetIncomeLossAvailableToCommonStockholdersBasic contextRef="q" id="netc" unitRef="usd" decimals="-3">815734000</g:NetIncomeLossAvailableToCommonStockholdersBasic>
 <g:ProfitLoss contextRef="q" id="all" unitRef="usd" decimals="-3">879902000</g:ProfitLoss>
 <g:EarningsPerShareDiluted contextRef="q" id="eps" unitRef="per" decimals="2">0.86</g:EarningsPerShareDiluted>
 <g:NetIncomeLoss contextRef="q" id="net2" unitRef="usd" decimals="-3">817103000</g:NetIncomeLoss>
 <g:NetIncomeLoss contextRef="child" id="sub" unitRef="usd" decimals="-3">650000000</g:NetIncomeLoss>
 <g:EarningsPerShareDiluted contextRef="ytd" id="epsytd" unitRef="per" decimals="2">2.20</g:EarningsPerShareDiluted>
 $EXTRA
 </xbrli:xbrl>'''
END="2026-09-30"
def context(name, start, *, end=END, cik=123, segment=""):
    return f'<xbrli:context id="{name}"><xbrli:entity><xbrli:identifier scheme="http://www.sec.gov/CIK">{cik}</xbrli:identifier>{segment}</xbrli:entity><xbrli:period><xbrli:startDate>{start}</xbrli:startDate><xbrli:endDate>{end}</xbrli:endDate></xbrli:period></xbrli:context>'

def member(axis="g:StatementClassOfStockAxis", value="g:CommonStockMember"):
    return f'<xbrli:segment><d:explicitMember dimension="{axis}">{value}</d:explicitMember></xbrli:segment>'

def fixture(**kwargs):
    ctx=(context("header","2026-01-01")+context("cover","2026-01-01",segment=member())+
         context("q","2026-07-01")+context("child","2026-07-01",segment=member("dei:LegalEntityAxis","g:ParentMember"))+
         context("ytd","2026-01-01")+kwargs.get("contexts",""))
    return XML.replace("$CONTEXTS",ctx).replace("$EXTRA",kwargs.get("extra",""))

LATEST={"form":"10-Q","accession":"0000000123-26-000012","date":"2026-10-15","reportDate":END,"doc":"abc-20260930.htm"}
URL="https://www.sec.gov/Archives/edgar/data/123/000000012326000012/abc-20260930_htm.xml"
SUB={"cik":123,"sic":6798,"tickers":["ABC"],"filings":{"recent":dict(zip(("form","accessionNumber","filingDate","reportDate","primaryDocument"),[(v,) for v in LATEST.values()]))}}
SUB["filings"]["recent"]={k:list(v) for k,v in SUB["filings"]["recent"].items()}
ASOF=date(2026,12,22)

def run(raw, **kwargs):
    raw=raw.encode()
    root,ns=parse_xbrl(raw)
    args=dict(submissions=SUB,ticker="ABC",cik=123,latest=LATEST,source_url=URL,asof=ASOF)
    return extract_latest_statement_evidence(raw,root,ns,**(args|kwargs))

class LatestTests(unittest.TestCase):
    def test_exact_receipts_no_reparse(self):
        raw=fixture().encode()
        root,ns=parse_xbrl(raw)
        with patch.object(ET,"iterparse",side_effect=AssertionError("must not parse again")),patch.object(ET,"fromstring",side_effect=AssertionError("must not parse again")):
            r=extract_latest_statement_evidence(raw,root,ns,submissions=SUB,ticker="ABC",cik=123,latest=LATEST,source_url=URL,asof=ASOF)
        self.assertEqual(r["sourceSHA256"],hashlib.sha256(raw).hexdigest())
        self.assertEqual((r["start"],r["end"],r["filed"]),("2026-07-01",END,LATEST["date"]))
        self.assertEqual(r["status"],"supplemental_not_merged")
        self.assertEqual(tuple(r["fields"][k]["value"] for k in ("revenue","netIncome","dilutedEps")),(2387518000,817103000,.86))
        self.assertEqual(r["fields"]["netIncome"]["factId"],"net")
        self.assertEqual(r["fields"]["dilutedEps"]["unit"],"USD/shares")
    def test_utility_tag_requires_industry_scope(self):
        xml=fixture().replace("g:Revenues","g:RegulatedAndUnregulatedOperatingRevenue")
        self.assertIsNone(run(xml))
        self.assertIsNotNone(run(xml,submissions=SUB|{"sic":"4911"}))
        self.assertIsNone(run(xml,submissions=SUB|{"sic":"49110"}))
    def test_latest_same_granularity_metadata_requirements(self):
        for changes in (
            {"ticker":"BAD"},{"cik":126},{"submissions":SUB|{"tickers":[]}},{"submissions":SUB|{"cik":7}},
            {"asof":date(2026,10,14)},{"source_url":URL+"?different=1"},
            {"source_url":URL.replace("abc","different")},{"latest":LATEST|{"accession":None}},
            {"latest":LATEST|{"date":"2026-10-31"}},{"latest":LATEST|{"form":"10-K"}},
            {"latest":LATEST|{"reportDate":"2026-09-29"}},
        ):
            with self.subTest(changes=changes):self.assertIsNone(run(fixture(),**changes))
        for add in (("10-Q/A","0000000123-26-000023","2026-10-20",END,"amend.htm"),
                    ("10-K","0000000123-26-000025","2026-12-21","2026-10-01","annual.htm"),
                    tuple(LATEST.values())):
            sub=copy.deepcopy(SUB)
            for col,val in zip(sub["filings"]["recent"].values(),add):col.append(val)
            with self.subTest(add=add):self.assertIsNone(run(fixture(),submissions=sub))
    def test_identity_and_no_cross_period_child_or_parent_guess(self):
        for a,b in (
            ('>123</xbrli:identifier>','>124</xbrli:identifier>'),('>0000000123</dei:','>0000000124</dei:'),
            ('>10-Q</dei:','>10-K</dei:'),('>Q3</dei:','>FY</dei:'),('>false</dei:','>true</dei:'),
            ('>2026-09-30</dei:','>2026-06-30</dei:'),('id="q"','id="ytd"'),
            ('contextRef="q"','contextRef="child"'),('>2026-07-01</xbrli:startDate>','>2026-01-01</xbrli:startDate>'),
            ('g:Revenues','g:RevenueFromContractWithCustomerExcludingAssessedTax'),
        ):
            with self.subTest(a=a,b=b): self.assertIsNone(run(fixture().replace(a,b)))
        xml=fixture().replace('g:NetIncomeLoss ', 'g:ProfitLoss ').replace('</g:NetIncomeLoss>', '</g:ProfitLoss>')
        self.assertIsNone(run(xml))
    def test_ambiguous_shares_and_numeric_validation(self):
        for a,b in (
            ('>Common Stock, $0.01 par value<','>Class A Common Stock, $0.01 par value<'),
            ('>Common Stock, $0.01 par value<','>American Depositary Shares<'),
            ('>ABC</dei:TradingSymbol>','>ABC-PA</dei:TradingSymbol>'),
            ('>c:USD<','>c:EUR<'),('>xbrli:shares<','>xbrli:pure<'),
            ('unitRef="per" decimals="2"','unitRef="per" decimals="2" xsi:nil="true"'),
            ('0.86</g:','NaN</g:'),('0.86</g:','1e1</g:'),
            ('>817103000</g:NetIncomeLoss>','>9007199254740992</g:NetIncomeLoss>'),
            ('id="net2" unitRef="usd" decimals="-3">817103000','id="net2" unitRef="usd" decimals="-3">817103001'),
        ):
            with self.subTest(a=a,b=b):self.assertIsNone(run(fixture().replace(a,b)))
        cls=context("other","2026-07-01",segment=member(value="g:ClassBMember"))
        for extra in (
            '<dei:Security12bTitle contextRef="other">Class B Common Stock</dei:Security12bTitle>',
            '<g:EarningsPerShareDiluted contextRef="other" id="extra" unitRef="per" decimals="2">0.86</g:EarningsPerShareDiluted>',
            '<g:EarningsPerShareDiluted xmlns:c="urn:forged" contextRef="q" id="extra" unitRef="per" decimals="2">0.86</g:EarningsPerShareDiluted>',
        ):
            with self.subTest(extra=extra):self.assertIsNone(run(fixture(contexts=cls,extra=extra)))
        # A second candidate duration for any requested field is ambiguous.
        different=context("almost","2026-07-02")
        eps='<g:EarningsPerShareDiluted contextRef="almost" id="extra" unitRef="per" decimals="2">0.86</g:EarningsPerShareDiluted>'
        self.assertIsNone(run(fixture(contexts=different,extra=eps)))
