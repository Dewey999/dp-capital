"""Review-only SEC public-data transport and isolated bounded cache.

No provider credentials except the existing SEC user-agent contact. No network
until a caller explicitly asks for SEC data. Local governor is NOT a global
autoscaling rate guarantee. Never deploy before shared-budget review.
"""
import datetime as dt
import email.utils
import json
import math
import os
import re
import threading
import time
import urllib.error
import urllib.request
from collections import OrderedDict

class SECBusy(RuntimeError):
    pass


class SECUnavailable(RuntimeError):
    pass


class _Flight:
    def __init__(self):
        self.done=threading.Event()
        self.payload=None
        self.failure=None
        self.discard=False


class SingleFlight:
    """Bounded cache of compact public JSON, one leader per exact key.

    Same-flight followers reuse the leader result (including failures/partial
    results), NEVER take over on timeout/failure. A later explicit request may
    become a new leader. Cache persisted values are serialized JSON bytes;
    returned objects are decoded separately, preventing mutation poisoning.
    max_bytes bounds payload bytes only, not Python metadata or transient memory.
    Memory-only no disk persistence. For raw CompanyFacts, cache=False is
    allowed and the object is READ ONLY by contract, shared until flight ends.
    """
    def __init__(self, *, max_entries=128, max_bytes=8*1024*1024,
                 max_item=2*1024*1024, max_flights=16, wait=30):
        if min(max_entries,max_bytes,max_item)<0 or max_flights<1 or wait<=0:
            raise ValueError("Invalid cache bounds")
        self.max_entries=max_entries
        self.max_bytes=max_bytes
        self.max_item=max_item
        self.max_flights=max_flights
        self.wait=wait
        self._lock=threading.Lock()
        self._lru=OrderedDict()
        self._flights={}
        self._size=0

    def _delete(self,key):
        self._size-=len(self._lru.pop(key)[1])

    def stats(self):
        with self._lock:
            return {"entries":len(self._lru),"bytes":self._size,"inflight":len(self._flights)}

    def peek(self,key):
        """Return a fresh existing compact value without a loader, waiting on
        a flight, network access, or mutation; callers may fail closed on miss."""
        with self._lock:
            hit=self._lru.get(key)
            if hit is None:return None
            if hit[0]<=time.monotonic():
                self._delete(key)
                return None
            payload=hit[1]
        return json.loads(payload)

    def invalidate(self,key):
        """Drop exact compact key, no request/cancel/takeover of active flight.

        An already active leader and followers may finish, but its result may
        not repopulate this key. Other keys remain untouched.
        """
        with self._lock:
            if key in self._lru:self._delete(key)
            flight=self._flights.get(key)
            if flight is not None:flight.discard=True

    def get(self,key,ttl,load,*,cache_if=None,cache=True):
        if not isinstance(ttl,(int,float)) or not math.isfinite(ttl) or ttl<0:
            raise ValueError("Invalid cache TTL")
        with self._lock:
            # Expired entries never return; opportunistically evict on access.
            now=time.monotonic()
            if cache:
                for k,(expires,_) in list(self._lru.items()):
                    if expires<=now:self._delete(k)
                hit=self._lru.get(key)
                if hit is not None:
                    self._lru.move_to_end(key)
                    # Decode outside lock.
                    payload=hit[1]; flight=None; owner=False
                else: payload=None
            else:payload=None
            if payload is None:
                flight=self._flights.get(key)
                owner=flight is None
                if owner:
                    if len(self._flights)>=self.max_flights:
                        raise SECBusy("SEC request queue is busy; retry manually later.")
                    flight=self._flights[key]=_Flight()
        if payload is not None:return json.loads(payload)
        if not owner:
            if not flight.done.wait(self.wait):
                raise SECBusy("SEC result still loading; retry manually later.")
            if flight.failure:
                # Don't retain exception tracebacks (possible credentials/context).
                kind,message=flight.failure
                raise kind(message)
            return json.loads(flight.payload) if cache else flight.payload

        try:
            result=load()
            # JSON bytes isolate public normalized data between callers. Large
            # results are returned but not retained after simultaneous readers.
            payload=json.dumps(result,separators=(",",":"),allow_nan=False,
                               ensure_ascii=False).encode("utf-8") if cache else result
            if cache and ttl>0 and len(payload)<=min(self.max_item,self.max_bytes) and (cache_if is None or cache_if(result)):
                with self._lock:
                    if not flight.discard:
                        if key in self._lru:self._delete(key)
                        self._lru[key]=(time.monotonic()+ttl,payload);self._size+=len(payload)
                        while len(self._lru)>self.max_entries or self._size>self.max_bytes:
                            self._delete(next(iter(self._lru)))
            flight.payload=payload
            return json.loads(payload) if cache else result
        except BaseException as exc:
            if isinstance(exc,SECBusy):flight.failure=(SECBusy,"SEC request queue is busy; retry manually later.")
            else:flight.failure=(SECUnavailable,"SEC request unavailable; retry manually later.")
            raise
        finally:
            with self._lock:
                # Publish completion before allowing a later explicit leader.
                flight.done.set()
                self._flights.pop(key,None)


# Isolated from market.cached (different archived service signatures). Bounded
# public data only; no raw CompanyFacts retention. Separate flight map so nested
# core/filing reads don't consume all raw-flight slots. Cache modes use distinct
# keys/cache instances.
_CACHE=SingleFlight()
_RAW=SingleFlight(max_entries=0,max_bytes=0,max_item=0,max_flights=2,wait=20)

def cached(key,ttl,load,*,cache_if=None):
    return _CACHE.get(key,ttl,load,cache_if=cache_if)

def peek(key):
    return _CACHE.peek(key)

def shared_facts(key,load):
    return _RAW.get(key,0,load,cache=False)


def invalidate(key):
    _CACHE.invalidate(key)


def _retry_after(value):
    """At least ten minutes on an explicit SEC access-denial/rate response."""
    try:
        n=float(value)
        if not math.isfinite(n) or n<0:raise ValueError
    except (ValueError,TypeError):
        try:
            date=email.utils.parsedate_to_datetime(value)
            if date is None or date.tzinfo is None:raise ValueError
            n=(date-dt.datetime.now(dt.timezone.utc)).total_seconds()
        except (ValueError,TypeError,OverflowError):n=0
    return max(600,n)


class LocalGovernor:
    """One local in-flight request; quiet time measured after complete response.

    Separate worker processes and containers have separate governors: NOT a
    global dispatcher. No fallback/retry. An overloaded caller fails quickly.
    """
    def __init__(self,*,interval=.5,max_wait=5):
        if not math.isfinite(interval) or interval<=0 or not math.isfinite(max_wait) or max_wait<=0:
            raise ValueError("Invalid SEC governor bounds")
        self.interval=interval;self.max_wait=max_wait
        self._lock=threading.Lock()
        self._next=0.0;self._pause=0.0

    def run(self,operation):
        deadline=time.monotonic()+self.max_wait
        if not self._lock.acquire(timeout=self.max_wait):
            raise SECBusy("SEC request queue is busy; retry manually later.")
        try:
            now=time.monotonic()
            if now<self._pause:
                raise SECUnavailable("SEC access is paused after a provider denial/rate limit.")
            delay=max(0,self._next-now)
            if now+delay>deadline:
                raise SECBusy("SEC request queue is busy; retry manually later.")
            if delay:time.sleep(delay)
            try:
                # Hold lock across actual HTTP send, body read and parsing so
                # scheduling stalls cannot bunch up starts behind the limiter.
                return operation()
            except urllib.error.HTTPError as exc:
                # urllib raises HTTPError with a response body/handle. Explicitly
                # close it while still holding the local serialization lock;
                # error responses must not rely on garbage collection.
                deny=exc.code in (403,429)
                quiet=_retry_after(exc.headers.get('Retry-After') if exc.headers else None) if deny else 600
                try:exc.close()
                except Exception:
                    self._pause=max(self._pause,time.monotonic()+quiet)
                    raise SECUnavailable("SEC response close failed; access paused.") from None
                if deny:
                    self._pause=max(self._pause,time.monotonic()+quiet)
                    raise SECUnavailable("SEC access is paused after a provider denial/rate limit.") from None
                raise SECUnavailable("SEC HTTP "+str(exc.code)+".") from None
            except (OSError,ValueError) as exc:
                raise SECUnavailable("SEC response unavailable or invalid.") from None
            finally:self._next=time.monotonic()+self.interval
        finally:self._lock.release()


_GOVERNOR=LocalGovernor()

class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

_OPENER=urllib.request.build_opener(urllib.request.ProxyHandler({}),_NoRedirect())


def _url(host,path):
    if not isinstance(path,str):raise ValueError("Invalid SEC path.")
    if host=="https://data.sec.gov" and re.fullmatch(r"/(?:api/xbrl/companyfacts|submissions)/CIK\d{10}\.json",path):
        return host+path
    if host=="https://www.sec.gov":
        if path in ("/files/company_tickers.json","/files/company_tickers_exchange.json"):
            return host+path
        if re.fullmatch(r"/Archives/edgar/data/\d+/\d{18}/[A-Za-z0-9_.-]+",path) and path.rsplit('/',1)[-1] not in (".",".."):
            return host+path
    raise ValueError("Invalid SEC path.")


def _contact():
    value=os.environ.get("DP_CAPITAL_SEC_CONTACT","").strip()
    if not re.fullmatch(r"[!-~]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}",value):
        raise SECUnavailable("SEC EDGAR contact is not configured.")
    return value


def _fetch(host,path,*,want_json):
    url=_url(host,path);contact=_contact()
    cap=24_000_000 if want_json else 25_000_000
    req=urllib.request.Request(url,headers={"User-Agent":"DP Capital "+contact,
          "Accept":"application/json" if want_json else "application/xml,text/xml,*/*"})
    def operation():
        with _OPENER.open(req,timeout=12) as res:
            data=res.read(cap+1)
            if len(data)>cap:raise SECUnavailable("SEC response exceeded size limit.")
        return json.loads(data) if want_json else data
    return _GOVERNOR.run(operation)


def request_json(host,path):
    return _fetch(host,path,want_json=True)

def request_bytes(path):
    return _fetch("https://www.sec.gov",path,want_json=False)
