"""Global summable alpha slots, allocated only for genuinely new frozen trials.

The existing validation formula .025/(n*(n+1)) is unchanged. Each slot may
be consumed once across all revisions and rollbacks, including failed,
insufficient, interrupted and orphaned archived attempts. Legacy calendar
slots remain spent; no old receipt is rewritten.
"""
import re
from store import load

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


def next_trial_slot(bucket,backup,key):
    # List both copies so a lost primary cannot silently reuse a spent alpha slot.
    # Deployment verifies the evaluator can list the private recovery bucket.
    # If permission is later revoked, new trials fail closed; existing trials are unaffected.
    names={b.name for store in (bucket,backup) for b in store.list_blobs(prefix="cycles/") if PATTERN.fullmatch(b.name)}
    if len(names)>10000:raise RuntimeError("Trial ledger scan limit; manual review required")
    receipts={}
    for name in sorted(names):
        original,copy=load(bucket,name),load(backup,name)
        if original is None or original!=copy:
            raise RuntimeError("Frozen trial recovery ledger mismatch")
        receipts[name]=original
    return slot(receipts,key)
