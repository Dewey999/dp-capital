"""Phase 4 OFFLINE review prototype. NOT installed into any serving backend.

RTDB Reference is dependency-injected. No Firebase import, credentials,
production read/write or network at import. Runtime initialization requires a
verified server-only node, explicit deployment opt-in, all-producer cutover,
and a separately approved deployment. Missing/disabled gate never authorizes
SEC networking. Do not use the factory against production during review.
"""
import datetime as dt
import email.utils
import math
import os
import re
import threading
import time
import urllib.error
import uuid


GATE_URL = "https://tracker-807d7-default-rtdb.firebaseio.com"
GATE_PROJECT = "tracker-807d7"
GATE_PATH = "/_dpCapitalServer/secEdgarGateV1"
GATE_MODE = "rtdb-gate-v1"
# Deployment must prove no actual client can assume this service-only principal.
GATE_AUTH_UID = "dp-capital-sec-gate-server-v1"
_SCHEMA = 1
_HEX = re.compile(r"^[a-f0-9]{32}$")
_MAX_SAFE_SECONDS = 2**53-1  # JSON safe integer; never automatically unlock.
_DEFAULT_PAUSE = 600


class GateUnavailable(RuntimeError):
    """Safe public-facing unavailable status, no token/credentials/URL."""


class SECNotFound(GateUnavailable):
    """A confirmed, closed upstream HTTP 404; no other failure implies absence."""
    http_status=404


class _Refused(Exception):
    """Explicit transaction callback abort; no database writes by this caller."""


class ClosedTransportError(RuntimeError):
    """Use ONLY when the upstream attempt/response definitely terminated.

    E.g. an already-closed response exceeded an allowed body size. Do not use
    for a timeout, connection ambiguity, interrupted read or uncertain send.
    """


def _token(value):
    return isinstance(value,str) and _HEX.fullmatch(value) is not None


def _shape(record):
    """Exact reserved schema. Corrupt, absent, older or foreign state is closed."""
    if not isinstance(record,dict) or type(record.get("schema")) is not int or record["schema"]!=_SCHEMA or not _token(record.get("epoch")):
        return False
    required={"schema","epoch","state"}
    mode=record.get("state")
    if mode in ("held","paused"):
        required.add("token")
        if not _token(record.get("token")):return False
    if mode=="paused":
        required.update(("status","minQuietSeconds","timingReviewRequired"))
        status=record.get("status");quiet=record.get("minQuietSeconds")
        if type(status) is not int or status not in (403,429):return False
        if type(quiet) is not int or not _DEFAULT_PAUSE<=quiet<=_MAX_SAFE_SECONDS:return False
        if type(record.get("timingReviewRequired")) is not bool:return False
    return mode in ("idle","halted","held","paused") and set(record)==required


def _record(epoch,state,**extra):
    return {"schema":_SCHEMA,"epoch":epoch,"state":state,**extra}


def _retry_after(headers):
    """Conservative operator recovery guidance; never auto-unlock the gate.

    Return (minimum_quiet_seconds, manual_review). A huge/unknown valid value
    is not truncated into an apparently safe automatic resume; manual review
    stays required. HTTP-date uses response Date when supplied, otherwise UTC
    now only as advisory. Recovery waits again after verified global drain.
    """
    # HTTP Retry-After and Date are singletons (RFC 9110). urllib's
    # HTTPMessage.get only returns the first repeated field, which can hide
    # a longer cooldown. Malformed duplicates require explicit timing review,
    # never a plausible short recovery duration.
    all_values=getattr(headers,"get_all",None)
    if callable(all_values):
        if any(len(all_values(key,[]) or [])>1 for key in ("Retry-After","Date")):
            return _MAX_SAFE_SECONDS,True
    raw=headers.get("Retry-After") if headers is not None else None
    if raw is None:return _DEFAULT_PAUSE,False
    if not isinstance(raw,str):return _DEFAULT_PAUSE,True
    raw=raw.strip()
    if re.fullmatch(r"[0-9]+",raw):
        if len(raw)>16:return _MAX_SAFE_SECONDS,True
        n=int(raw)
        if n>_MAX_SAFE_SECONDS:return _MAX_SAFE_SECONDS,True
        return max(_DEFAULT_PAUSE,n),False
    try:
        stop=email.utils.parsedate_to_datetime(raw)
        if stop is None or stop.tzinfo is None:raise ValueError
        date_header=headers.get("Date")
        if isinstance(date_header,str):
            start=email.utils.parsedate_to_datetime(date_header)
            if start is None or start.tzinfo is None:raise ValueError
            authoritative=True
        else:start=dt.datetime.now(dt.timezone.utc);authoritative=False
        n=(stop-start).total_seconds()
        if not math.isfinite(n) or n>_MAX_SAFE_SECONDS:
            return _MAX_SAFE_SECONDS,True
        return max(_DEFAULT_PAUSE,math.ceil(n)),not authoritative
    except (ValueError,TypeError,OverflowError):
        return _DEFAULT_PAUSE,True


class RtdbLeaseStore:
    """Linearizable conditional state changes using Firebase Admin Reference.

    Reference.transaction(update) returns the committed value or raises. Its
    callback may be replayed on conditional-write conflicts. It contains no
    SEC, cloud read/write outside the transaction, timing or release side
    effects. An explicit busy/corrupt/old marker aborts rather than writes a
    no-op record. A commit with uncertain acknowledgement grants no lease.
    """
    def __init__(self,reference,epoch,*,max_callback_attempts=3,token_factory=None):
        if not _token(epoch):raise GateUnavailable("SEC gate configuration unavailable.")
        if type(max_callback_attempts) is not int or not 1<=max_callback_attempts<=3:
            raise GateUnavailable("SEC gate configuration unavailable.")
        if not callable(getattr(reference,"transaction",None)):
            raise GateUnavailable("SEC gate configuration unavailable.")
        self._ref=reference;self._epoch=epoch;self._max=max_callback_attempts
        self._new_token=token_factory or (lambda:uuid.uuid4().hex)

    def _change(self,expect,next_record):
        attempts=0
        def update(current):
            nonlocal attempts
            attempts+=1
            if attempts>self._max or not _shape(current) or current["epoch"]!=self._epoch or not expect(current):
                raise _Refused()
            # SDK may call again after a failed ETag precondition; deterministic
            # token/desired state captured once. Never make external calls here.
            return dict(next_record)
        try:
            committed=self._ref.transaction(update)
        except _Refused:
            raise GateUnavailable("SEC shared gate is unavailable or busy.") from None
        except Exception:
            # If network error occurred after server commit, the state may be
            # held/paused/idle as requested. We do not infer success, re-read
            # to resume, retry or use the local governor as fallback.
            raise GateUnavailable("SEC shared gate transition not confirmed.") from None
        if attempts==0 or not _shape(committed) or committed!=next_record:
            raise GateUnavailable("SEC shared gate transition not confirmed.")

    def acquire(self):
        token=self._new_token()
        if not _token(token):raise GateUnavailable("SEC shared gate transition not confirmed.")
        held=_record(self._epoch,"held",token=token)
        self._change(lambda r:r["state"]=="idle",held)
        return token

    def release(self,token):
        if not _token(token):raise GateUnavailable("SEC shared gate transition not confirmed.")
        self._change(lambda r:r["state"]=="held" and r["token"]==token,
                     _record(self._epoch,"idle"))

    def pause(self,token,status,headers=None):
        if not _token(token) or type(status) is not int or status not in (403,429):
            raise GateUnavailable("SEC shared gate transition not confirmed.")
        quiet,manual=_retry_after(headers)
        self._change(lambda r:r["state"]=="held" and r["token"]==token,
                     _record(self._epoch,"paused",token=token,status=status,
                             minQuietSeconds=quiet,timingReviewRequired=manual))


class DurableGate:
    """One network attempt under confirmed nonexpiring lease until closure.

    The operation must perform exactly one request (no redirects/retries) and
    return only after body completion and closure. JSON/XML parsing belongs
    after this boundary, not within the lease. An uncertain network failure,
    crash, cancelled call or interrupted sleep leaves the durable lease held.
    A deny changes it to paused; either state blocks all other producers.
    """
    def __init__(self,store,*,quiet_seconds=.5,clock=None,sleep=None):
        if not isinstance(quiet_seconds,(int,float)) or not math.isfinite(quiet_seconds) or quiet_seconds<.25:
            raise GateUnavailable("SEC gate configuration unavailable.")
        self._store=store;self._quiet=float(quiet_seconds)
        self._clock=clock or time.monotonic;self._sleep=sleep or time.sleep
        # One local contender at a time: a known busy worker must not amplify
        # shared RTDB reads. All cross-worker authorization still comes only
        # from the durable transaction. No waiting, polling or SEC retries.
        self._local=threading.Lock()

    def _release_after_quiet(self,token):
        # Always wait on this process's monotonic clock after response closure,
        # with the durable lease still held. Never compare clocks across nodes.
        deadline=self._clock()+self._quiet
        while True:
            left=deadline-self._clock()
            if left<=0:break
            self._sleep(left)
        self._store.release(token)

    def run(self,operation):
        if not self._local.acquire(blocking=False):
            raise GateUnavailable("SEC shared gate is unavailable or busy.")
        try:return self._run(operation)
        finally:self._local.release()

    def _run(self,operation):
        token=self._store.acquire()  # definitively committed or no operation.
        try:
            value=operation()
        except urllib.error.HTTPError as exc:
            if exc.code in (403,429):
                # Close response first; failure to close still leaves held and
                # cannot authorize others. Pause transition uncertainty leaves
                # held or paused, either closed. No automatic resume.
                try:exc.close()
                except Exception:
                    raise GateUnavailable("SEC shared gate paused; recovery required.") from None
                self._store.pause(token,exc.code,exc.headers)
                raise GateUnavailable("SEC shared gate paused; recovery required.") from None
            # Explicit non-denial terminal response, close before unlock.
            try:exc.close()
            except Exception:
                raise GateUnavailable("SEC shared gate remains held; review required.") from None
            self._release_after_quiet(token)
            if exc.code==404:
                raise SECNotFound("SEC HTTP 404.") from None
            raise GateUnavailable("SEC response unavailable.") from None
        except ClosedTransportError:
            self._release_after_quiet(token)
            raise GateUnavailable("SEC response unavailable.") from None
        except Exception:
            # An exception from an interrupted/unknown transport does not
            # prove the previous request terminated. Safe loss of availability.
            # No release, no logging of potentially private exception content.
            raise GateUnavailable("SEC shared gate remains held; review required.") from None
        # BaseException deliberately propagates with lease held; process death
        # during HTTP or quiet interval cannot trigger auto lease reuse.
        self._release_after_quiet(token)
        return value


def make_store(*,mode,epoch,db_module,app):
    """Explicit opt-in wiring sketch; no call in review package runtime.

    A reviewed deployment must create a separately named Firebase Admin app
    only after proving its existing ADC permissions, exact project/URL and
    secure rules. App should have short httpTimeout to protect optional popup
    calls. No unrestricted URL, path, token or UID supplied by request data.
    Default/disabled mode fails closed WITHOUT resolving database reference.
    """
    if mode!=GATE_MODE or not _token(epoch):
        raise GateUnavailable("SEC shared gate is not configured.")
    if app is None or getattr(app,"project_id",None)!=GATE_PROJECT:
        raise GateUnavailable("SEC shared gate is not configured.")
    # Admin SDK can switch to a local emulator even with an HTTPS URL if this
    # env variable is present. Production global coordination must never be
    # satisfied by a per-process emulator or a default app with 120s timeout.
    if os.environ.get("FIREBASE_DATABASE_EMULATOR_HOST"):
        raise GateUnavailable("SEC shared gate is not configured.")
    options=getattr(app,"options",None)
    timeout=options.get("httpTimeout") if callable(getattr(options,"get",None)) else None
    if type(timeout) not in (int,float) or not math.isfinite(timeout) or not 0<timeout<=3:
        raise GateUnavailable("SEC shared gate is not configured.")
    if options.get("databaseURL")!=GATE_URL or options.get("databaseAuthVariableOverride")!={"uid":GATE_AUTH_UID}:
        raise GateUnavailable("SEC shared gate requires restricted authorization.")
    # This is dependency injection only; the caller would supply already-
    # authorized firebase_admin.db and app after release review.
    try:ref=db_module.reference(GATE_PATH,app=app,url=GATE_URL)
    except Exception:
        raise GateUnavailable("SEC shared gate is not configured.") from None
    return RtdbLeaseStore(ref,epoch)
