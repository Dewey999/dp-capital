"""Unwired Phase 4 transport sketch, paired with sec_rtdb_gate.

No default gate (or fallback to Phase 3 process-only governor). Construction
requires an explicitly supplied confirmed DurableGate. Validation runs before
acquisition, and parsing after response closure/quiet/release. No live calls in
review; tests inject a completely fake opener/store.
"""
import json
import urllib.request

from sec_rtdb_gate import ClosedTransportError, DurableGate, GateUnavailable
# Reuse the Phase 3 exact host/path allowlist, no-proxy/no-redirect handler,
# and existing contact validation, but NOT its local-only request function.
from sec_reliability import _url, _contact, _NoRedirect


class GateTransport:
    def __init__(self,gate,*,opener=None,json_cap=24_000_000,filing_cap=25_000_000):
        if not isinstance(gate,DurableGate):
            raise GateUnavailable("SEC shared gate unavailable.")
        if type(json_cap) is not int or not 1<=json_cap<=24_000_000 or type(filing_cap) is not int or not 1<=filing_cap<=25_000_000:
            raise GateUnavailable("SEC shared gate unavailable.")
        self._gate=gate;self._json_cap=json_cap;self._filing_cap=filing_cap
        self._opener=opener or urllib.request.build_opener(urllib.request.ProxyHandler({}),_NoRedirect())

    def _read(self,host,path,*,want_json):
        # URL and contact errors happen before any gate traffic.
        url=_url(host,path);contact=_contact()
        cap=self._json_cap if want_json else self._filing_cap
        request=urllib.request.Request(url,headers={"User-Agent":"DP Capital "+contact,
            "Accept":"application/json" if want_json else "application/xml,text/xml,*/*"})
        def operation():
            # Request exactly once; default opener does not redirect/retry.
            # A normal return or explicit size failure occurs only after close.
            with self._opener.open(request,timeout=12) as response:
                body=response.read(cap+1)
            if len(body)>cap:raise ClosedTransportError("SEC response too large.")
            return body
        raw=self._gate.run(operation)
        # Parser errors after complete closure and quiet spacing must not
        # permanently pause a healthy transport. No retry or alternate source.
        if want_json:
            try:return json.loads(raw)
            except ValueError:
                raise GateUnavailable("SEC response unavailable.") from None
        return raw

    def request_json(self,host,path):
        return self._read(host,path,want_json=True)

    def request_bytes(self,path):
        return self._read("https://www.sec.gov",path,want_json=False)
