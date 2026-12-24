"""Run the same mock dashboard workflow on Linux Playwright WebKit."""
from pathlib import Path
p=Path(__file__).resolve().parents[1]/'tests/smoke.py'
s=p.read_text().replace("pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])","pw.webkit.launch()").replace('page.wait_for_timeout(700)',"page.locator('body.dashboard-ready').wait_for()")
assert 'pw.webkit.launch()' in s
exec(compile(s,str(p),'exec'),{'__file__':str(p)})
