"""Global summable alpha slots, allocated only for genuinely new frozen trials.

The existing validation formula .025/(n*(n+1)) is unchanged. Each slot may
be consumed once across all revisions and rollbacks, including failed,
insufficient, interrupted and orphaned archived attempts. Legacy calendar
slots remain spent; no old receipt is rewritten.
"""
import re
from store import load, archive

PATTERN=re.compile(r"cycles/[^/]+/t-\d{4}-\d{2}-\d{2}/frozen\.json$")
PROTOCOL="unique-trial-slot-v2"


def slot(receipts, key):
    used={}
    for name,receipt in receipts.items():
        n=receipt.get("number") if isinstance(receipt,dict) else None
        if type(n) is not int or n<1:
            raise ValueError("Invalid frozen trial alpha slot")
        if n in used and used[n]!=name:
            raise ValueError("Duplicate historic alpha slots; manual review required")
        used[n]=name
    if key in receipts:
        return receipts[key]["number"]
    n=1
    while n in used:n+=1
    return n


LEDGER="cycles/alpha-v2/legacy.json"
CLAIMS="cycles/alpha-v2/slots/"


def legacy_inventory(bucket,backup):
    """Owner preflight only. Requires listing both private buckets."""
    names={b.name for store in (bucket,backup) for b in store.list_blobs(prefix="cycles/") if PATTERN.fullmatch(b.name)}
    if len(names)>10000:raise RuntimeError("Trial ledger scan limit; manual review required")
    receipts={}
    for name in sorted(names):
        original,copy=load(bucket,name),load(backup,name)
        if original is None or original!=copy:
            raise RuntimeError("Frozen trial recovery ledger mismatch")
        receipts[name]=original
    slot(receipts,"")
    return {name:r["number"] for name,r in receipts.items() if r.get("numberProtocol")!=PROTOCOL}


def next_trial_slot(bucket,backup,key):
    # The owner seeds a verified legacy inventory at release. Direct mirrored
    # slot claims avoid needing broad recovery-bucket list rights in the job.
    legacy=load(bucket,LEDGER)
    if legacy is None or legacy!=load(backup,LEDGER) or legacy.get("protocol")!=PROTOCOL:
        raise RuntimeError("Verified legacy alpha inventory unavailable")
    entries=legacy.get("slots")
    if not isinstance(entries,dict):raise RuntimeError("Invalid alpha inventory")
    old={name:{"number":n} for name,n in entries.items()}
    slot(old,"")
    used=set(entries.values())
    # Check original frozen receipts that still exist, including a possible
    # legacy trial created after migration/rollback. Untracked legacy spending
    # requires owner reconciliation, never automatic budget reuse.
    for blob in bucket.list_blobs(prefix="cycles/"):
        name=blob.name
        if not PATTERN.fullmatch(name):continue
        r=load(bucket,name)
        if r is None or r!=load(backup,name):
            raise RuntimeError("Frozen trial recovery ledger mismatch")
        n=r.get("number")
        if type(n) is not int or n<1:raise RuntimeError("Invalid trial number")
        if r.get("numberProtocol")==PROTOCOL:
            claim=load(bucket,CLAIMS+str(n)+".json")
            if claim!={"trial":name,"number":n} or claim!=load(backup,CLAIMS+str(n)+".json"):
                raise RuntimeError("Unverified alpha slot claim")
        elif entries.get(name)!=n:
            raise RuntimeError("Legacy trial not in sealed alpha inventory")
        if name==key:return n
    # A slot is spent as soon as claimed, even if the frozen trial is not
    # subsequently issued. Existing archived claims remain spent on rollback.
    for n in range(1,10001):
        if n in used:continue
        path=CLAIMS+str(n)+".json"
        a,b=load(bucket,path),load(backup,path)
        if a is not None or b is not None:
            if a is None or a!=b or a.get("number")!=n:
                raise RuntimeError("Alpha claim recovery mismatch")
            if a.get("trial")==key:return n
            continue
        value={"trial":key,"number":n}
        if archive(bucket,backup,path,value)!=value:
            raise RuntimeError("Concurrent alpha allocation")
        return n
    raise RuntimeError("Alpha slot capacity exhausted")
