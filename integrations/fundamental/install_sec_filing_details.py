"""Offline review installer; no network, deployment, or credential handling."""
import ast
from pathlib import Path
import sys

def once(s,old,new):
    if s.count(old)!=1: raise ValueError('Backend source shape differs; stop and inspect.')
    return s.replace(old,new,1)

def install(root):
    root=Path(root); main=root/'main.py'
    modules=['filing_extract.py','sec_filing_details.py','beneficial_extract.py','financial_health_evidence.py','reported_q4_eps.py','exhibit_discovery.py','q4_exhibit_validation.py','reported_quarter_financials.py','latest_statement_evidence.py','latest_health_evidence.py','recognized_borrowing_evidence.py','period_debt_evidence.py','cash_reconciliation_evidence.py','longterm_carrying_evidence.py','foreign_issuer_evidence.py','foreign_reported_share.py','foreign_discovery.py','historical_q4_evidence.py','exhibit99_review.py','class_annual_q4.py','class_period_evidence.py','class_quarter_route.py','issuer_fcf_reconciliation.py','sector_balance_evidence.py','cash_note_evidence.py','parent_equity_evidence.py','balance_scope_evidence.py','sector_statement_evidence.py','foreign_quarter_route.py','native_quarter_table.py']
    if any((root/x).exists() for x in modules): raise ValueError('Existing filing candidate; stop.')
    s=main.read_text()
    s=once(s,'import edgar\n','import edgar\nimport sec_filing_details\n')
    s=once(s,"'sec-financials',","'sec-financials','sec-fundamental-filings',")
    anchor="        if path=='sec-financials':return result(200,edgar.financials(data,uid))"
    s=once(s,anchor,anchor+"\n        if path=='sec-fundamental-filings':return result(200,sec_filing_details.enrich(data,uid))")
    code={x:Path(__file__).with_name(x).read_text() for x in modules}
    for x in [s,*code.values()]: ast.parse(x)
    main.write_text(s)
    for x,v in code.items(): (root/x).write_text(v)

if __name__=='__main__':
    if len(sys.argv)!=2: raise SystemExit('Usage: python install_sec_filing_details.py EXPORTED_BACKEND_DIRECTORY')
    install(sys.argv[1])
