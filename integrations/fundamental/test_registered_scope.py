import unittest
from filing_extract import _parse
from beneficial_extract import registered_security_scope,title_relation

def raw(*,form='10-Q',cik='123',end='2026-09-30',extra='',symbol='AB-B',other_symbol='AB-A',title='Class B Common Stock, $0.01 par value',other_title='Class A Common Stock'):
    def ctx(id):
        return f'<x:context id="{id}"><x:entity><x:identifier scheme="http://www.sec.gov/CIK">{cik}</x:identifier></x:entity><x:period><x:startDate>2026-01-01</x:startDate><x:endDate>{end}</x:endDate></x:period></x:context>'
    def pair(id,t,s):
        return f'<d:Security12bTitle contextRef="{id}">{t}</d:Security12bTitle><d:TradingSymbol contextRef="{id}">{s}</d:TradingSymbol>'
    return f'<x:xbrl xmlns:x="http://www.xbrl.org/2003/instance" xmlns:d="http://xbrl.sec.gov/dei/2026" xmlns:evil="https://example.com">{ctx("a")}{ctx("b")}<d:DocumentType contextRef="a">{form}</d:DocumentType>{pair("a",title,symbol)}{pair("b",other_title,other_symbol)}{extra}</x:xbrl>'

def scope(data,**kw):
    args={'issuer_cik':123,'ticker':'AB.B','source_url':'https://www.sec.gov/Archives/edgar/data/123/000000012326000001/a_htm.xml','filed':'2026-11-01','report_date':'2026-09-30'}
    args.update(kw)
    return registered_security_scope(_parse(data),**args)

class RegisteredScope(unittest.TestCase):
    def test_distinct_class(self):
        s=scope(raw()); self.assertEqual(s['registeredTitle'],'Class B Common Stock, $0.01 par value')
        self.assertEqual(title_relation('Class A Common Stock',s),'other-registered-title')
        self.assertEqual(title_relation('CLASS B COMMON STOCK',s),'selected-registered-title')
        self.assertEqual(title_relation('Common Stock',s),'unresolved')
        self.assertEqual(title_relation('Class B Common Stock ($0.01 par value)',s),'selected-registered-title')
    def test_adr_foreign_distinction(self):
        self.assertIsNone(scope(raw(form='20-F',title='Common Shares')))
        self.assertEqual(title_relation('American Depositary Shares',scope(raw())), 'unresolved')
    def test_identity_and_period(self):
        self.assertIsNone(scope(raw(cik='124')))
        self.assertIsNone(scope(raw(end='2025-09-30')))
        self.assertIsNone(scope(raw(),source_url='https://www.sec.gov/Archives/edgar/data/124/000000012326000001/a_htm.xml'))
    def test_ambiguous_symbol_and_duplicate(self):
        self.assertIsNone(scope(raw(other_symbol='AB-B')))
        self.assertIsNone(scope(raw(extra='<d:TradingSymbol contextRef="a">AB-B</d:TradingSymbol>')))
        self.assertEqual(title_relation('Class B Common Stock',scope(raw(other_title='Class B Common Stock'))),'unresolved')
    def test_spoof_namespace(self):
        self.assertIsNone(scope(raw(symbol='OTHER',extra='<evil:TradingSymbol contextRef="a">AB-B</evil:TradingSymbol>')))
