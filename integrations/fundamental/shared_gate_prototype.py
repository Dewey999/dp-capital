"""OFFLINE design prototype, deliberately NOT wired to backend or Firebase.

The store must provide linearizable try_acquire(token) and release(token).
The lease is NONEXPIRING. At most one live SEC operation globally only if every
caller (all processes/services/revisions and owner scripts) participates.
An ambiguous store operation, access denial, or abrupt worker death requires
manual safe recovery. No auto expiration or retry.
"""
import time
import uuid
import urllib.error


class GateUnavailable(RuntimeError):
    pass


class SharedGate:
    def __init__(self,store,*,interval=.5):
        if interval<=0:raise ValueError("invalid quiet period")
        self.store=store;self.interval=interval

    def run(self,operation):
        token=uuid.uuid4().hex
        try:
            if self.store.try_acquire(token) is not True:
                raise GateUnavailable("Shared SEC governor is busy or paused.")
        except Exception:
            # No operation if acquisition outcome is unknown. If remotely
            # committed, the nonexpiring lock remains held pending inspection.
            raise GateUnavailable("Shared SEC governor did not grant a verified lease.") from None
        # Never perform HTTP in an atomic transaction callback, which may run
        # multiple times. Only a definitively successful lease authorizes it.
        release=True
        try:
            return operation()
        except urllib.error.HTTPError as exc:
            if exc.code in (403,429):
                # Keep the shared lease closed; operator verifies termination
                # and observes at least SEC's 10-minute quiet period/Retry-After
                # before reset. Avoid independent clocks or auto expiry.
                release=False
                raise GateUnavailable("SEC access denied/rate-limited; shared gate held.") from None
            raise
        except BaseException as exc:
            # Signals/abrupt termination do not authorize overlapping clients.
            # A routine Exception from a completed transport attempt is safe
            # after quiet interval; an incomplete BaseException remains held.
            if not isinstance(exc,Exception):release=False
            raise
        finally:
            if release:
                # Must sleep while still holding the durable lease. If process
                # crashes or stalls, it remains held (safe loss of availability).
                time.sleep(self.interval)
                try:
                    if self.store.release(token) is not True:
                        raise GateUnavailable("Shared lease release not confirmed.")
                except Exception:
                    # If release did commit, quiet period already occurred.
                    # Otherwise it remains held. Never retry automatically.
                    raise GateUnavailable("Shared lease release not confirmed.") from None
