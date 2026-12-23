"""Verify namespace-only iteration preserves complete XML validation and tree shape."""
import io,unittest,xml.etree.ElementTree as ET
from filing_extract import parse_xbrl,_canonical_qname
from financial_health_evidence import parsed
from ttm_source_reconciliation import _exact_xml_facts

X='http://www.xbrl.org/2003/instance'
class NamespaceOnly(unittest.TestCase):
    def test_complete_tree_nested_rebindings_and_text_tails(self):
        raw=f'<x:xbrl xmlns:x="{X}" xmlns:p="urn:one"><p:a k="v">text<p:b xmlns:p="urn:two"/>tail</p:a><p:c/></x:xbrl>'.encode()
        old=ET.iterparse(io.BytesIO(raw),events=('start-ns','end'))
        ns={}
        for ev,item in old:
            if ev=='start-ns':n,u=item;ns.setdefault(n,set()).add(u)
        r,n=parse_xbrl(raw);self.assertEqual(n,ns)
        self.assertEqual(ET.tostring(r),ET.tostring(old.root))
        self.assertEqual(n["p"],{"urn:one","urn:two"})
        self.assertIsNone(_canonical_qname("p:a",n))
        r2,n2=parsed(raw);self.assertEqual(ET.tostring(r2),ET.tostring(r));self.assertEqual(n2,n)
    def test_failure_after_last_namespace_still_detected(self):
        raw=f'<x:xbrl xmlns:x="{X}"><x:a/></x:xbrl>'.encode()
        for bad in (raw+b'<extra/>',raw[:-1],raw.replace(b'<x:a/>',b'<x:a>')):
            for fn in (parse_xbrl,parsed):
                with self.assertRaises(ET.ParseError):fn(bad)
            with self.assertRaises(ValueError):_exact_xml_facts(bad,42)
    def test_reject_dtd_entity_before_elementtree(self):
        for raw in (b'<!DoCtYpE x><x/>',b'<!EnTiTy y><x/>'):
            for fn in (parse_xbrl,parsed):
                with self.assertRaises(ValueError):fn(raw)
            with self.assertRaises(ValueError):_exact_xml_facts(raw,42)
    def test_default_namespace_and_no_elements_namespace_events(self):
        r,ns=parsed(b'<root><one/></root>')
        self.assertEqual(r.tag,'root');self.assertEqual(len(r),1);self.assertEqual(ns,{})
        r,ns=parse_xbrl(f'<xbrl xmlns="{X}"/>'.encode())
        self.assertEqual(r.tag,'{'+X+'}xbrl');self.assertEqual(ns,{'':{X}})
if __name__=='__main__':unittest.main()
