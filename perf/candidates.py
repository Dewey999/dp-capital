"""Local-only comparison. All rows are generated. No external providers."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import subprocess,os,threading,json
os.chdir(Path(__file__).resolve().parent)
class Local(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Local)
threading.Thread(target=server.serve_forever,daemon=True).start()
subprocess.run(['node_modules/.bin/esbuild','node_modules/@duckdb/duckdb-wasm/dist/duckdb-browser.mjs','--bundle','--format=esm','--outfile=node_modules/duck.mjs'],check=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for kind in ['chart','grid','sql']:
        p=b.new_page()
        p.on('pageerror',lambda e:print(str(e)[:180],file=__import__('sys').stderr))
        p.on('response',lambda r:print(r.status,r.url,file=__import__('sys').stderr) if r.status>=400 else None)
        p.goto('http://127.0.0.1:'+str(server.server_port)+'/')
        c=p.context.new_cdp_session(p);c.send('Performance.enable')
        def metrics():
            return {x['name']:x['value'] for x in c.send('Performance.getMetrics')['metrics']}
        start=metrics()
        data=p.evaluate(Path('candidates.js').read_text(),kind)
        end=metrics()
        data['main']={k:end[k]-start[k] for k in ['TaskDuration','JSHeapUsedSize','LayoutCount']}
        print(json.dumps(data),flush=True)
        p.close()
    b.close()
server.shutdown()
