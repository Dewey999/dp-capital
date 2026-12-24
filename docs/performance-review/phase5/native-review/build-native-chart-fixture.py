"""Create a self-contained local offline component fixture, NOT full app or native validation.
Usage: python build-native-chart-fixture.py IMMUTABLE_P4_CHECKOUT OUTPUT.html
No third-party dependency, network access, credentials, hosted service or runtime source edits.
"""
from pathlib import Path
import sys,re,hashlib,base64,html,json,subprocess
root=Path(sys.argv[1]).resolve();out=Path(sys.argv[2]);here=Path(__file__).resolve().parent
REF='41f810a92c0994fb820035e1497206e066b90542';TREE='d860647a484810578775a331517e483fa15da0da'
git=lambda *a:subprocess.check_output(['git','-C',str(root),*a],text=True).strip()
assert git('rev-parse','HEAD')==REF and git('rev-parse','HEAD^{tree}')==TREE
assert not git('status','--porcelain','--untracked-files=no'),'Only clean exact P4 source permitted'
paths=['index.html','assets/js/price-chart.js','assets/js/exchange-calendar.js','assets/css/price-chart.css','assets/css/base.css','assets/css/workspace.css']
raw={p:(root/p).read_bytes() for p in paths};sources={p:v.decode('utf-8') for p,v in raw.items()}
h=lambda b:hashlib.sha256(b).hexdigest()
# Balanced div extraction for these exact, bounded known public component subtrees; no full dashboard/auth markup.
def extract(id):
 s=sources['index.html'];anchor=f'<div id="{id}">';assert s.count(anchor)==1
 begin=s.index(anchor);depth=0
 for m in re.finditer(r'</?div\b[^>]*>',s[begin:],re.I):
  depth+=-1 if m.group(0).startswith('</') else 1
  if depth==0:return s[begin:begin+m.end()]
 raise ValueError('unterminated component '+id)
refs=extract('dpPriceRefs');chart=extract('dpPriceChart')
assert len(refs)<3000 and len(chart)<7000
for fragment in (refs,chart):
 assert not re.search(r'<\s*(?:script|iframe|form|object|embed|link|img)\b|\b(?:src|href|action|on[a-z]+)\s*=',fragment,re.I),'Unexpected active/remote element in exact source markup'
# Exact theme variable blocks from public base/Workspace styles, preserving original chart stylesheet bytes.
base=sources['assets/css/base.css'];ws=sources['assets/css/workspace.css']
patterns=[(base,r':root\s*\{[^}]+\}'),(base,r':root\[data-mode="light"\]\s*\{[^}]+\}'),(ws,r':root\[data-theme=mono\]\[data-mode=dark\]\s*\{[^}]+\}')]
theme=[]
for text,pat in patterns:
 m=re.search(pat,text);assert m,pat;theme.append(m.group(0))
css=sources['assets/css/price-chart.css'];wrapper=(here/'native-chart-wrapper.css').read_text();fixture=(here/'native-chart-fixture.js').read_text();calendar=sources['assets/js/exchange-calendar.js'];renderer=sources['assets/js/price-chart.js']
for style in theme+[css,wrapper]:assert not re.search(r'url\s*\(|@import|</style',style,re.I),'Unexpected remote/style breakout'
for script in [calendar,renderer,fixture]:
 assert not re.search(r'</script',script,re.I),'Unexpected script breakout';assert not re.search(r'\b(?:fetch\s*\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|serviceWorker|sendBeacon|window\.open)\b',script),'Unexpected live/network/storage primitive'
# Hash allow only these exact inline scripts. No external image/font/resource, fetch/socket, form, frame, worker, media, object or manifest.
script_list=[calendar,renderer,fixture];csp="default-src 'none'; script-src "+' '.join("'sha256-"+base64.b64encode(hashlib.sha256(v.encode()).digest()).decode()+"'" for v in script_list)+"; style-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; font-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; media-src 'none'; manifest-src 'none'; base-uri 'none'; form-action 'none'"
metadata={'runtimeCommit':REF,'runtimeTree':TREE,'assetSha256':{p:h(v) for p,v in raw.items()},'markupSha256':{'priceRefs':h(refs.encode()),'priceChart':h(chart.encode())},'embeddedThemeRulesSha256':h('\n'.join(theme).encode()),'fixtureWrapperSha256':h(wrapper.encode()),'fixtureControllerSha256':h(fixture.encode()),'syntheticClock':'2026-12-14 15:00:00 UTC','noLiveApp':True}
rows=''.join('<dt>'+html.escape(k)+'</dt><dd><code>'+html.escape(v)+'</code></dd>' for k,v in [('Published runtime',REF),('Tree',TREE),('Synthetic clock',metadata['syntheticClock']),*metadata['assetSha256'].items(),('Extracted price refs markup',metadata['markupSha256']['priceRefs']),('Extracted chart markup',metadata['markupSha256']['priceChart']),('Fixture controller',metadata['fixtureControllerSha256'])])
page='''<!doctype html><html lang="en" data-mode="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DP Capital — Offline chart component review (synthetic only)</title><meta http-equiv="Content-Security-Policy" content="'''+html.escape(csp,quote=True)+'''"><meta name="referrer" content="no-referrer"><style>'''+ '\n'.join(theme)+'\n'+css+'\n'+wrapper+'''</style></head><body><main class="fixture-shell"><header class="fixture-banner"><p class="fixture-badge">OFFLINE COMPONENT FIXTURE · SYNTHETIC ONLY</p><h1>DP Capital — Phase 4 chart review</h1><p>Exact published chart/calendar code and extracted chart markup, with local test bars and illustrative zones only. Not the full dashboard, not live market data, not a trading signal. No login, keys, telemetry or provider connection. Native interaction review only.</p></header><div class="fixture-controls"><fieldset><legend>Synthetic series (not your watchlist)</legend><button type="button" data-fixture-ticker="DEMO-A" aria-pressed="true">DEMO-A</button><button type="button" data-fixture-ticker="DEMO-B" aria-pressed="false">DEMO-B</button></fieldset><fieldset><legend>Component appearance</legend><button type="button" data-fixture-theme="light" aria-pressed="false">Light</button><button type="button" data-fixture-theme="dark" aria-pressed="true">Dark</button><button type="button" data-fixture-theme="oled" aria-pressed="false">OLED</button></fieldset><fieldset><legend>Review available panel width</legend><button type="button" data-fixture-width="1120px" aria-pressed="true">Wide</button><button type="button" data-fixture-width="720px" aria-pressed="false">Compact</button><button type="button" data-fixture-width="420px" aria-pressed="false">Narrow</button></fieldset><fieldset><legend>Optional local pulse</legend><button type="button" id="fixturePulse" aria-pressed="false">Start synthetic quote pulse</button></fieldset></div><p class="fixture-status" id="fixtureSelected" aria-live="polite"></p><p class="fixture-caption">Use the real chart's timeframe buttons, Candles/Line, S/R, Volume, and Expand. Ctrl/Command + wheel or keyboard +/− zoom; drag/pan, hover or arrow keys to inspect bars. Zones and quotes are computed only by this synthetic fixture, not Shelf Lean.</p><section id="proApp" class="fixture-panel"><div class="fixture-card">'''+refs+'''</div><section id="v122Tech">'''+chart+'''</section></section><section class="fixture-actions"><button type="button" id="fixtureCadence">Check local browser frame callbacks (optional)</button><p id="fixtureResult" class="fixture-result" role="status">Not measured. This is not a physical screen refresh-rate assertion.</p><p id="fixtureError" class="fixture-error" role="alert" hidden></p></section><details class="fixture-metadata"><summary>Exact source provenance &amp; safety</summary><p>Chart/calendar scripts embedded byte-for-byte, chart CSS embedded unchanged, two component subtrees extracted from the pinned public index. Independent wrapper/controller generates synthetic bars in memory. No production origin guard modified; full application, true authentication, provider integration, native Dock web app and production latency not qualified. Meta CSP permits only these exact script hashes and denies connections, all external resource loading and forms.</p><dl>'''+rows+'''</dl></details></main>'''+''.join('<script>'+v+'</script>' for v in script_list)+'''</body></html>\n'''
assert not re.search(r'<\s*(?:a|form|iframe|object|embed|img|link)\b|\b(?:src|href|action)\s*=\s*["\'](?:https?:|//)',page,re.I),'Unexpected links/remote asset'
out.write_bytes(page.encode());manifest=out.with_suffix('.manifest.json');metadata.update({'htmlSha256':h(out.read_bytes()),'bytes':out.stat().st_size,'scriptHashes':[h(s.encode()) for s in script_list],'contentSecurityPolicy':csp});manifest.write_text(json.dumps(metadata,indent=2)+'\n');print(f'Wrote {out.name} ({out.stat().st_size} bytes), SHA256 {metadata["htmlSha256"]}; manifest {manifest.name}')
