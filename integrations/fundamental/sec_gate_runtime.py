"""OPTIONAL Phase 4 gate wiring, never invoked by base installers.

Use only after explicit owner-approved protected existing RTDB rules/IAM,
producer drain and authorized deployment. Lazy named app uses existing ADC
implicitly; no key file or user key, no modification of default Firebase app.
Mode/epoch is trusted deployment configuration, not request content. Missing,
changed, disabled or unavailable configuration always closes this SEC path.
"""
import os
import threading
import re

from sec_rtdb_gate import (DurableGate,GateUnavailable,GATE_MODE,GATE_PROJECT,
                           GATE_URL,GATE_AUTH_UID,make_store)
from sec_rtdb_transport import GateTransport
from sec_reliability import _url,_contact

_APP_NAME="dp-capital-sec-shared-gate-v1"
_HTTP_TIMEOUT=2
_QUIET_SECONDS=.25  # global lease only; NOT Phase 3 separate local governor.
_lock=threading.Lock()
_transport=None
_epoch=None


def _configured():
    mode=os.environ.get("DP_CAPITAL_SEC_GATE_MODE","")
    epoch=os.environ.get("DP_CAPITAL_SEC_GATE_EPOCH","")
    if mode!=GATE_MODE or not re.fullmatch(r"[a-f0-9]{32}",epoch):
        raise GateUnavailable("SEC shared gate is not configured.")
    if any(os.environ.get(k) for k in ("FIREBASE_DATABASE_EMULATOR_HOST","FIREBASE_AUTH_EMULATOR_HOST",
                                      "FIRESTORE_EMULATOR_HOST","DP_V9_LOCAL")):
        raise GateUnavailable("SEC shared gate is not configured.")
    if os.environ.get("DP_CAPITAL_PROJECT")!=GATE_PROJECT:
        raise GateUnavailable("SEC shared gate is not configured.")
    if any(os.environ.get(k) not in (None,"",GATE_PROJECT) for k in ("GOOGLE_CLOUD_PROJECT","GCLOUD_PROJECT","GCP_PROJECT")):
        raise GateUnavailable("SEC shared gate is not configured.")
    return mode,epoch


def _get_transport(mode,epoch):
    global _transport,_epoch
    with _lock:
        if _transport is not None:
            if _epoch!=epoch:raise GateUnavailable("SEC shared gate configuration changed; restart required.")
            return _transport
        try:
            # Lazy import, no SDK initialization on dashboard startup/cache hits.
            import firebase_admin
            from firebase_admin import db
            try:app=firebase_admin.get_app(_APP_NAME)
            except ValueError:
                # Credential omitted: existing runtime application default
                # identity only. No real Firebase call in offline tests.
                app=firebase_admin.initialize_app(options={"projectId":GATE_PROJECT,
                    "databaseURL":GATE_URL,"httpTimeout":_HTTP_TIMEOUT,
                    "databaseAuthVariableOverride":{"uid":GATE_AUTH_UID}},name=_APP_NAME)
            opts=app.options
            if (app.project_id!=GATE_PROJECT or opts.get("databaseURL")!=GATE_URL or opts.get("httpTimeout")!=_HTTP_TIMEOUT
                or opts.get("databaseAuthVariableOverride")!={"uid":GATE_AUTH_UID}):
                raise GateUnavailable("SEC shared gate is not configured.")
            store=make_store(mode=mode,epoch=epoch,db_module=db,app=app)
            tr=GateTransport(DurableGate(store,quiet_seconds=_QUIET_SECONDS))
        except GateUnavailable:raise
        except Exception:
            raise GateUnavailable("SEC shared gate unavailable.") from None
        _transport=tr;_epoch=epoch
        return tr


def fetch(host,path,*,want_json):
    mode,epoch=_configured()
    _url(host,path);_contact()  # validate before any DB resolution.
    if not want_json and host!="https://www.sec.gov":
        raise ValueError("Invalid SEC path.")
    transport=_get_transport(mode,epoch)
    return transport.request_json(host,path) if want_json else transport.request_bytes(path)
