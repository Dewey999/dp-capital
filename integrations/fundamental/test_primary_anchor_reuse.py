import unittest
from unittest.mock import patch
from exhibit_discovery import Anchors,parse_primary_anchors,official_exhibit_url
from exhibit99_review import official_exhibit99_url
C=42;A="0000000042-26-000001";P="main.htm";URL="https://www.sec.gov/Archives/edgar/data/42/000000004226000001/e.htm"
RAW=b'<table><tr><td>99.1</td><td><a href="e.htm">Earnings release</a></td></tr></table>'
class AnchorReuse(unittest.TestCase):
 def test_same_request_parse_reused_and_wrong_raw_reparsed(self):
  parsed=parse_primary_anchors(RAW)
  self.assertEqual(official_exhibit_url(RAW,C,A,P,_parsed=parsed),URL)
  with patch.object(Anchors,"feed",side_effect=AssertionError("redundant parse")):
   self.assertEqual(official_exhibit_url(RAW,C,A,P,_parsed=parsed),URL)
  # Stale/mismatched primary must not authorize an exhibit link from another source
  altered=RAW.replace(b"e.htm",b"https://example.invalid/e.htm")
  self.assertIsNone(official_exhibit_url(altered,C,A,P,_parsed=parsed))
 def test_strict_vs_replacement_and_no_weakening(self):
  raw=RAW+b"\xff"
  r=parse_primary_anchors(raw)
  self.assertIsNotNone(r);self.assertFalse(r.strict)
  self.assertEqual(official_exhibit_url(raw,C,A,P,_parsed=r),URL)
  self.assertIsNone(parse_primary_anchors(raw,strict=True,_parsed=r))
  self.assertIsNone(official_exhibit99_url(raw,C,A,P,_parsed=r))
 def test_strict_parse_preserves_ambiguity_external_and_cross_accession(self):
  for invalid in [RAW.replace(b"e.htm",b"https://example.invalid/e.htm"),
      RAW.replace(b"e.htm",b"../other/e.htm"),
      RAW.replace(b"</table>",b'<tr><td>99.1</td><td><a href="other.htm">Earnings release</a></td></tr></table>')]:
   self.assertIsNone(official_exhibit_url(invalid,C,A,P,_parsed=parse_primary_anchors(invalid,strict=True)))
 def test_explicit_99_reuses_same_strict_parser_and_rejects_99_1(self):
  raw=b'<table><tr><td>99</td><td><a href="e.htm">Press release reporting financial results for fourth quarter</a></td></tr></table>'
  p=parse_primary_anchors(raw,strict=True)
  self.assertEqual(official_exhibit99_url(raw,C,A,P,_parsed=p),URL)
  self.assertIsNone(official_exhibit99_url(RAW,C,A,P,_parsed=parse_primary_anchors(RAW)))
if __name__=="__main__":unittest.main()
