"""Owner-run read-only policy audit; do not run without owner approval.

Uses the existing Cloud Shell OAuth session to GET only /.settings/rules.json.
No user data, no rule/state writes, no secret-key retrieval, no new login.
Never prints OAuth token or full rules; only target-relevant sanitized policy
shapes. Dynamic conditions always require private review, never auto approval.
"""
import argparse
import json
import re
import subprocess
import urllib.error
import urllib.request

DB="https://tracker-807d7-default-rtdb.firebaseio.com"
TARGET=("_dpCapitalServer","secEdgarGateV1")
_FIELDS={*TARGET,"schema","epoch","state","token","status","minQuietSeconds","timingReviewRequired"}
_MAX_ROWS=100
_MAX_BODY=1_000_000


def _sanitize(v):
    if v is None:return "absent"
    if type(v) is bool:return v
    if not isinstance(v,str):return "malformed (redacted)"
    compact=v.strip()
    if compact=="true":return True
    if compact=="false":return False
    # A small exact recognized set is enough to diagnose common root-wide
    # grants. All other dynamic rules are wholly redacted (no identifiers,
    # quoted literals, regexes or user paths in any returned output).
    compact=re.sub(r"\s+","",compact)
    common={"auth!=null":"conditional: any authenticated client",
            "auth!==null":"conditional: any authenticated client",
            "auth==null":"conditional: unauthenticated client",
            "auth===null":"conditional: unauthenticated client",
            "true":"literal true"}
    return common.get(compact,"conditional (expression redacted; owner private review required)")


def audit(document):
    if not isinstance(document,dict) or not isinstance(document.get("rules"),dict):
        raise ValueError("Unexpected rule document.")
    rules=document["rules"];rows=[];truncated=False
    def walk(node,path,depth,on_target=False):
        nonlocal truncated
        if len(rows)>=_MAX_ROWS:truncated=True;return
        if depth>20:truncated=True;return
        if not isinstance(node,dict):
            rows.append({"path":path,"read":"malformed (redacted)","write":"malformed (redacted)"})
            return
        # Rules present with explicit null are invalid/unreviewed (not absent).
        def val(field):
            return _sanitize(node[field]) if field in node and node[field] is not None else ("malformed (redacted)" if field in node else "absent")
        rows.append({"path":path,"read":val(".read"),"write":val(".write")})
        if not on_target and depth<len(TARGET):
            key=TARGET[depth]
            if key in node:walk(node[key],path.rstrip("/")+"/"+key,depth+1,on_target=depth+1==len(TARGET))
            # Conservatively inspect wildcard siblings too. This may flag
            # dynamic grants requiring review even if an exact sibling wins.
            for i,(k,v) in enumerate(node.items(),1):
                if isinstance(k,str) and k.startswith("$"):walk(v,path.rstrip("/")+"/<wildcard#"+str(i)+">",depth+1,on_target=depth+1==len(TARGET))
        else:
            # Descendant grants can overwrite state fields or add malformed
            # child keys. Include all descendant read/write paths with names
            # redacted except fixed gate schema fields. No user paths printed.
            for i,(k,v) in enumerate(node.items(),1):
                if len(rows)>=_MAX_ROWS:truncated=True;break
                if isinstance(k,str) and k.startswith("."):continue
                label=k if k in _FIELDS else "<child#"+str(i)+">"
                walk(v,path.rstrip("/")+"/"+label,depth+1,on_target=True)
    walk(rules,"/",0)
    values=[row[x] for row in rows for x in ("read","write")]
    unsafe=any(v is True for v in values)
    dynamic=any((v is not False and v!="absent" and v is not True) for v in values)
    if unsafe:assessment="UNSAFE_LITERAL_CLIENT_GRANT"
    elif truncated or dynamic:assessment="REVIEW_REQUIRED"
    else:assessment="NO_RELEVANT_CLIENT_GRANT_VISIBLE_IN_RETURNED_RULE_TREE"
    return {"target":"/"+"/".join(TARGET),"assessment":assessment,"truncated":truncated,
            "relevant_sanitized_rules":rows,
            "limitations":"Not proof of effective runtime IAM, all producers, actual gate existence or complete security. Dynamic conditions and wildcard applicability require owner private review."}

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

def read_rules():
    # Token exists only in this process memory and HTTPS Authorization header.
    # No shell variable export, URL query, command-line header, token file,
    # logging, display or printing raw errors. If scope/auth fails, STOP.
    try:
        completed=subprocess.run(["gcloud","auth","print-access-token","--quiet","--verbosity=error"],
            check=True,capture_output=True,text=True,timeout=30)
        token=completed.stdout.strip()
        if not token or any(c.isspace() for c in token):raise ValueError
        req=urllib.request.Request(DB+"/.settings/rules.json",headers={"Authorization":"Bearer "+token,"Accept":"application/json"},method="GET")
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
        with opener.open(req,timeout=12) as res:
            body=res.read(_MAX_BODY+1)
        if len(body)>_MAX_BODY:raise ValueError
        return json.loads(body)
    except urllib.error.HTTPError as exc:
        raise SystemExit("Read-only rules lookup stopped: HTTP "+str(exc.code)+". No retry, no changes.") from None
    except (OSError,ValueError,subprocess.SubprocessError):
        raise SystemExit("Read-only rules lookup stopped. No retry, no changes.") from None

def main():
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument("--owner-authorized-read-only",action="store_true",
                      help="Run only with owner's explicit authorization; no writes.")
    parsed=args.parse_args()
    if not parsed.owner_authorized_read_only:
        raise SystemExit("STOP: owner authorization required for this metadata GET.")
    try:out=audit(read_rules())
    except ValueError:raise SystemExit("Unexpected rules metadata; no raw data printed.") from None
    print(json.dumps(out,indent=2))

if __name__=="__main__":main()
