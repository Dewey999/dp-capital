"""Offline hash-gated prompt-only update to the reviewed V2 Claude strike release."""
import argparse, hashlib
from pathlib import Path

BASE_SHA256='d4b4720a9851e201ac2321df05b9090e3309657ca01abe3cf2770bdaa3ebf8ba'
EVENT_INSTRUCTION=(
    'MANDATORY EVENT-RISK ASSESSMENT FOR ALL SIX STRIKES: Before selecting prices, explicitly evaluate the impact of recent material news and announcements, earnings and company-specific catalysts, scheduled macroeconomic events, historical volatility and overnight/weekend/holiday gap risk from research time through the exact targetDate. '
    'Use the existing news and catalyst searches to check for relevant dated earnings and macro events; combine queries within the existing search target and cap, and do not issue additional requests or searches solely for strikes. '
    'Assess timing, magnitude, directional asymmetry and uncertainty for both put and covered-call sides. Incorporate substantiated downside risk into put distances, upside risk into call distances and material two-sided event uncertainty into both; adjust distances as warranted by the evidence rather than applying arbitrary fixed buffers or treating news as a directional prediction. '
    'Use conservative, balanced and aggressive distances in that order for each side, keeping all six grounded in independently researched structure and volatility. '
    'Distinguish confirmed dates from tentative or unscheduled risk, and do not invent events or prices. If event coverage is incomplete, explicitly identify the uncertainty rather than assuming no risk. In the existing expiration commentary, briefly identify the relevant event-risk considerations and how they affected the strike estimates, or explain why no additional adjustment was justified. '
)
def apply(path):
    p=Path(path); original=p.read_bytes()
    if hashlib.sha256(original).hexdigest()!=BASE_SHA256:
        raise ValueError('Unreviewed serving strike source; stop.')
    source=original.decode('utf-8')
    anchor='Do not make additional web searches specifically for strikes. '
    if source.count(anchor)!=1:raise ValueError('Reviewed prompt anchor missing or ambiguous.')
    source=source.replace(anchor,anchor+EVENT_INSTRUCTION,1)
    compile(source,str(p),'exec');p.write_text(source,encoding='utf-8')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('research_py',type=Path);apply(parser.parse_args().research_py)
    print('Event-aware Claude strike prompt patched; no deployment performed.')
