"""Bounded explicit 6-K filing-index proof, independent from live route.

No automatic discovery from filename guesses/ordinary popup. The caller must
already have an official accession-index URL (e.g. SEC filing detail link);
exact SEC same-accession document table proves EX-99.1 candidate. The financial
parser separately verifies issuer, native currency, period and content.
"""
import re
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit,parse_qs
from foreign_discovery import sixk_target, Budget, HOST, ACC, DOC

class DocTables(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.depth=0;self.active=False;self.rows=[];self.row=None;self.cell=None;self.hrefs=[]
        self.tables=[];self.header=[];self.skip=0
    def handle_starttag(self,t,a):
        a=dict(a)
        if t in ('script','style','noscript'):self.skip+=1
        if self.skip:return
        if t=='table':
            self.depth+=1
            if self.depth==1:
                self.active=a.get('summary','').strip().casefold()=='document format files'
                self.rows=[]
        if self.active and self.depth==1:
            if t=='tr':self.row=[]
            if t in ('td','th') and self.row is not None:self.cell=[];self.hrefs=[]
            if t=='a' and self.cell is not None and isinstance(a.get('href'),str):self.hrefs.append(a['href'])
    def handle_data(self,v):
        if self.skip:return
        if self.active and self.depth==1 and self.cell is not None:self.cell.append(v)
        if len(self.header)<10000:self.header.append(v)
    def handle_endtag(self,t):
        if t in ('script','style','noscript') and self.skip:self.skip-=1;return
        if self.skip:return
        if self.active and self.depth==1:
            if t in ('td','th') and self.cell is not None:
                self.row.append((' '.join(' '.join(self.cell).split()),self.hrefs[:]))
                self.cell=None
            if t=='tr' and self.row is not None:
                if self.row:self.rows.append(self.row)
                self.row=None
        if t=='table':
            if self.depth==1 and self.active:self.tables.append(self.rows);self.active=False
            self.depth=max(0,self.depth-1)

def _doc_link(index_url,href,base):
    if not isinstance(href,str):return None
    u=urlsplit(urljoin(index_url,href))
    if u.scheme!='https' or u.netloc!='www.sec.gov' or u.fragment:return None
    path=u.path
    if path in ('/ix','/ixviewer/doc/action'):
        # Accept the SEC's own viewer wrapper only if the sole explicit
        # doc parameter is an exact same-accession path. Never fetch viewer.
        q=parse_qs(u.query,keep_blank_values=True)
        if set(q)!={'doc'} or len(q['doc'])!=1:return None
        path=q['doc'][0]
    elif u.query:return None
    if not path.startswith(base):return None
    name=path[len(base):]
    if not DOC.fullmatch(name):return None
    return HOST+path

def index_exhibit(raw,index_url,target):
    if not isinstance(raw,bytes) or not raw or len(raw)>2_000_000:return None
    if not isinstance(index_url,str) or not target or not ACC.fullmatch(target['accession']):return None
    expected={HOST+target['base']+target['accession']+'-index.htm',HOST+target['base']+target['accession']+'-index.html'}
    if index_url not in expected:return None
    p=DocTables()
    try:p.feed(raw.decode('utf-8','strict'))
    except (UnicodeError,ValueError):return None
    if len(p.tables)!=1:return None
    table=p.tables[0]
    if not table or [x[0].casefold() for x in table[0]]!=['seq','description','document','type','size']:return None
    primary=[];exhibits=[]
    for r in table[1:]:
        if len(r)!=5:continue
        seq,desc,doc,form,size=[x[0] for x in r]
        if not seq.isdigit():continue
        if form not in ('6-K','EX-99.1'):continue
        if len(r[2][1])!=1:return None
        url=_doc_link(index_url,r[2][1][0],target['base'])
        if not url:return None
        filename=url.rsplit('/',1)[-1]
        # Exact visible filename must agree with link. SEC inline marker
        # suffix may be present, never accept a different named document.
        if doc not in (filename,filename+' iXBRL'):return None
        if form=='6-K':primary.append((url,filename))
        else:exhibits.append((url,filename,desc))
    if len(primary)!=1 or primary[0][1]!=target['primary'] or len(exhibits)!=1:return None
    exhibit,file,description=exhibits[0]
    if exhibit==primary[0][0]:return None
    return {'indexUrl':index_url,'primaryUrl':primary[0][0],'url':exhibit,'accession':target['accession'],
            'reportDate':target['reportDate'],'filed':target['filed'],'description':description,
            'proof':'Official SEC document format files table explicitly identifies exact same-accession Exhibit 99.1 and primary 6-K. Data not yet verified.'}

def discover_selected_index(submissions,cik,ticker,fetch,asof,*,accession,report_end,index_url):
    out={'status':'unavailable','proof':None,'raw':None,'paths':[],'partial':False,'reason':None}
    t=sixk_target(submissions,cik,ticker,asof,accession=accession,report_end=report_end)
    if not t:out['reason']='No exact current selected 6-K';return out
    if index_url not in {HOST+t['base']+t['accession']+'-index.htm',HOST+t['base']+t['accession']+'-index.html'}:
        out['reason']='Exact same-accession official filing-index URL required';return out
    b=Budget(fetch)
    try:
        raw=b.get(urlsplit(index_url).path)
        proof=index_exhibit(raw,index_url,t)
        if not proof:out['reason']='Unambiguous primary/exhibit type and scope not established';return out
        result=b.get(urlsplit(proof['url']).path)
        out.update(status='source-discovered-not-financially-validated',proof=proof,raw=result);return out
    except (RuntimeError,OSError,ValueError,TypeError):
        out['partial']=True;out['reason']='SEC source temporarily unavailable; no automatic retry';return out
    finally:out['paths']=b.paths[:]
