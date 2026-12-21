"""Offline allowlist-only patch for the reconstructed event-aware Claude release."""
import argparse
import hashlib
from pathlib import Path

BASE_SHA256 = '2924266ba9c54126eb75627598d1eab5cdbbf728503fd52b9ecff398efa7910e'
OLD = "MODELS=frozenset((MODEL,'claude-sonnet-5-5','claude-opus-5-5'))"
NEW = "MODELS=frozenset((MODEL,'claude-sonnet-5-5','claude-opus-5-5','claude-sonnet-5-6','claude-opus-5-6'))"

def apply(path):
    path = Path(path)
    original = path.read_bytes()
    if hashlib.sha256(original).hexdigest() != BASE_SHA256:
        raise ValueError('Unreviewed serving research.py; stop and review the current source.')
    src = original.decode('utf-8')
    if src.count(OLD) != 1:
        raise ValueError('Reviewed model allowlist missing or ambiguous.')
    patched = src.replace(OLD, NEW, 1)
    compile(patched, str(path), 'exec')
    path.write_bytes(patched.encode('utf-8'))

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('research_py', type=Path)
    apply(p.parse_args().research_py)
    print('Claude 5.6 allowlist patched. No other changes or deployment performed.')
