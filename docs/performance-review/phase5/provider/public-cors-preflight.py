"""Credential-free read-only CORS preflight to the exact established backend URLs.
No data/POST body, Authorization value, login, provider call, redirect, origin override or mutation.
The Origin header is the CORS preflight query, not impersonation or an attempt to bypass browser checks.
No inference of live authentication/entitlements/actual provider data from OPTIONS.
"""
import json, subprocess, sys
from datetime import datetime, timezone
endpoints={
 'market':'https://us-central1-tracker-807d7.cloudfunctions.net/dpCapitalV1Api/market',
 'vault-status':'https://dpcapitalvaultpilot-yb2ljno5wq-uc.a.run.app/vault-status'
}
origins={'approved-production':'https://dewey999.github.io','unapproved-local-review':'http://localhost:8000'}
repeat_only=set(sys.argv[1:])
for name,url in endpoints.items():
 for label,origin in origins.items():
  if repeat_only and f'{name}:{label}' not in repeat_only: continue
  args=['curl','--disable','--silent','--show-error','--max-time','20','--connect-timeout','10','--proto','=https','--max-redirs','0','--request','OPTIONS','--header','Origin: '+origin,'--header','Access-Control-Request-Method: POST','--header','Access-Control-Request-Headers: authorization,content-type','--output','/dev/null','--dump-header','-','--write-out','\nSTATUS:%{http_code}\n',url]
  p=subprocess.run(args,capture_output=True,text=True)
  lines=p.stdout.splitlines()
  # Never print other headers or raw body; no cookies, IDs or credentials requested/returned.
  fields={}
  for line in lines:
   if ':' in line:
    k,v=line.split(':',1);k=k.lower().strip()
    if k in {'access-control-allow-origin','access-control-allow-headers','access-control-allow-methods','vary','status'}:
     fields[k]=v.strip()
  result={'checkedUTC':datetime.now(timezone.utc).isoformat(),'endpoint':name,'originLabel':label,'origin':origin,'transportExit':p.returncode,**fields}
  result['corsForPostAuthHeaders']=fields.get('status','').startswith('2') and fields.get('access-control-allow-origin') in (origin,'*') and 'post' in fields.get('access-control-allow-methods','').lower().split(',') # normalized below
  if fields.get('status','').startswith('2'):
   methods=[m.strip().lower() for m in fields.get('access-control-allow-methods','').split(',')]
   headers=[h.strip().lower() for h in fields.get('access-control-allow-headers','').split(',')]
   result['corsForPostAuthHeaders']=fields.get('access-control-allow-origin') in (origin,'*') and 'post' in methods and {'authorization','content-type'}<=set(headers)
  result['outcome']='NOT_OBSERVED' if fields.get('status') in (None,'000') else ('ALLOWED' if result['corsForPostAuthHeaders'] else 'DENIED_OR_INCOMPLETE')
  if result['outcome']=='NOT_OBSERVED':result['corsForPostAuthHeaders']=None
  print(json.dumps(result),flush=True)
