"""Prepare (never deploy) the valuation route in a clean service source directory."""
import ast
from pathlib import Path
import sys


def install(root):
    root = Path(root)
    main = root / 'main.py'
    adapter = root / 'valuation.py'
    vault = root / 'account_vault.py'
    original = main.read_text()
    if adapter.exists() or "'finn-valuation'" in original:
        raise ValueError('Route already exists; inspect the source manually.')
    def replace_once(s, old, new):
        if s.count(old) != 1:
            raise ValueError('Source differs from expected route structure; inspect manually.')
        return s.replace(old, new, 1)
    updated = replace_once(original, 'import finnhub\n', 'import finnhub\nimport valuation\n')
    updated = replace_once(updated, "'finn-eps-history',", "'finn-eps-history','finn-valuation',")
    anchor = "        if path=='finn-eps-history':return result(200,finnhub.eps_history(data,uid))"
    updated = replace_once(updated, anchor, anchor+"\n        if path=='finn-valuation':return result(200,valuation.fundamentals(data,uid))")
    # Managed requests must use exactly the same Finnhub credential resolution.
    vault_updated = None
    if vault.exists():
        vault_updated = replace_once(vault.read_text(), "'finn-eps-history'), 'finnhub'", "'finn-eps-history','finn-valuation'), 'finnhub'")
        ast.parse(vault_updated)
    elif 'account_vault' in updated:
        raise ValueError('Missing Account Vault source.')
    ast.parse(updated)
    adapter_text = Path(__file__).with_name('valuation.py').read_text()
    ast.parse(adapter_text)
    main.write_text(updated)
    if vault_updated is not None:
        vault.write_text(vault_updated)
    adapter.write_text(adapter_text)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python integrations/install_valuation.py BACKEND_SOURCE')
    install(sys.argv[1])
