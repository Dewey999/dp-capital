"""Private same-request scope reuse must preserve independent receipt evaluators."""
import copy
import unittest
from unittest.mock import patch
from filing_extract import parse_xbrl
import latest_statement_evidence as statement
import latest_health_evidence as health
from test_latest_statement_evidence_phase6 import fixture,context,SUB,LATEST,URL,ASOF

class SharedScope(unittest.TestCase):
    def evaluate(self,raw,**changes):
        raw=raw.encode();root,ns=parse_xbrl(raw)
        kw=dict(submissions=SUB,ticker='ABC',cik=123,latest=LATEST,source_url=URL,asof=ASOF)|changes
        expected=(statement.extract_latest_statement_evidence(raw,root,ns,**kw),health.extract_latest_health_evidence(raw,root,ns,**kw))
        with patch.object(statement,'_scope',wraps=statement._scope) as scan:
            prepared=statement._prepare_latest_scope(raw,root,ns,**kw)
            if prepared is None:
                actual=(None,None)
            else:
                prior=copy.deepcopy(prepared)
                common={k:kw[k] for k in ('cik','latest','source_url')}
                s=statement._extract_latest_statement_prepared(raw,root,prepared,submissions=kw['submissions'],**common)
                self.assertEqual(prepared,prior)
                h=health._extract_latest_health_prepared(raw,root,prepared,**common)
                self.assertEqual(prepared,prior)
                actual=(s,h)
        self.assertEqual(actual,expected)
        return actual
    def xml(self,extra='',contexts=''):
        instant='<xbrli:context id="instant"><xbrli:entity><xbrli:identifier scheme="http://www.sec.gov/CIK">123</xbrli:identifier></xbrli:entity><xbrli:period><xbrli:instant>2026-09-30</xbrli:instant></xbrli:period></xbrli:context>'
        cash='<g:CashAndCashEquivalentsAtCarryingValue contextRef="instant" id="cash" unitRef="usd" decimals="-3">30000000</g:CashAndCashEquivalentsAtCarryingValue>'
        return fixture(extra=cash+extra,contexts=instant+contexts)
    def test_both_valid(self):
        s,h=self.evaluate(self.xml())
        self.assertEqual(s['fields']['dilutedEps']['value'],.86)
        self.assertEqual(h['fields']['cash']['value'],30_000_000)
    def test_statement_conflict_does_not_block_health(self):
        s,h=self.evaluate(self.xml(extra='<g:NetIncomeLoss contextRef="q" id="bad" unitRef="usd" decimals="-3">1</g:NetIncomeLoss>'))
        self.assertIsNone(s);self.assertEqual(h['fields']['cash']['value'],30_000_000)
    def test_health_conflict_does_not_block_statement(self):
        s,h=self.evaluate(self.xml(extra='<g:CashAndCashEquivalentsAtCarryingValue contextRef="instant" id="bad" unitRef="usd" decimals="-3">10000000</g:CashAndCashEquivalentsAtCarryingValue>'))
        self.assertIsNone(h);self.assertEqual(s['fields']['dilutedEps']['value'],.86)
    def test_duplicate_id_rejected(self):
        self.assertEqual(self.evaluate(self.xml(contexts=context('q','2026-07-01'))),(None,None))
    def test_wrong_source_or_identity_rejected(self):
        for changes in ({'cik':456},{'ticker':'XYZ'},{'source_url':'https://example.com/x.xml'}):
            self.assertEqual(self.evaluate(self.xml(),**changes),(None,None))

if __name__=='__main__': unittest.main()
