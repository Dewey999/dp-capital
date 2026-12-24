"""Narrow review-only source discovery for an explicitly labeled Exhibit 99
(not 99.1). No network, no filename inference or automatic route change.
Caller still requires verified primary issuer and direct fiscal EPS proof.
"""
import re
from urllib.parse import urljoin,urlsplit
from exhibit_discovery import parse_primary_anchors,ACC,NAME,official_exhibit_url

def official_exhibit99_url(raw,cik,accession,primary,*,_parsed=None,allow_three_twelve=False):
    if not isinstance(raw,bytes) or len(raw)>3_000_000 or not ACC.fullmatch(accession) or not NAME.fullmatch(primary):return None
    # Do not bypass any ambiguity in existing 99.1 discovery.
    shared=parse_primary_anchors(raw,strict=True,_parsed=_parsed,limit=3_000_000)
    if shared is None or official_exhibit_url(raw,cik,accession,primary,_parsed=shared):return None
    p=shared.parser
    for cells,links in p.rows:
        if any(re.match(r'^(?:exhibit\s*)?99\.1\b',x.strip(),re.I) for x in cells) or any(re.match(r'^(?:exhibit\s*)?99\.1\b',x.strip(),re.I) for _,x in links):return None
    for a,b in p.links:
        if re.match(r'^(?:exhibit\s*)?99\.1\b',b.strip(),re.I):return None
    base=f'https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace("-","")}/'
    proven=set()
    for cells,links in p.rows:
        label=next((v.strip() for v in cells if v.strip()),'')
        if not re.fullmatch(r'(?:exhibit\s*)?99',label,re.I):continue
        desc=' '.join(cells)
        # Exact visibly described earnings release for fourth quarter.
        # Actual fiscal period is separately checked by exhibit parser.
        legacy=bool(re.search(r'\bpress release\b.{0,240}\breporting\b.{0,100}\bfinancial results\b.{0,60}\bfourth quarter\b',desc,re.I))
        descriptive=allow_three_twelve and bool(re.search(r'\bnews release dated [A-Za-z]+ \d{1,2}, 20\d{2}, containing (?:its|the) financial results for the three and twelve months ended [A-Za-z]+ \d{1,2}, 20\d{2}\b',desc,re.I))
        if not legacy and not descriptive:continue
        urls={urljoin(base+primary,href) for href,_ in links}
        if len(urls)!=1:return None
        url=next(iter(urls));u=urlsplit(url)
        if u.scheme!='https' or u.netloc!='www.sec.gov' or u.query or u.fragment: return None
        prefix=f'/Archives/edgar/data/{cik}/{accession.replace("-","")}/'
        if not u.path.startswith(prefix):return None
        name=u.path[len(prefix):]
        if not NAME.fullmatch(name) or name==primary or not name.lower().endswith(('.htm','.html')):return None
        proven.add(url)
    return next(iter(proven)) if len(proven)==1 else None
