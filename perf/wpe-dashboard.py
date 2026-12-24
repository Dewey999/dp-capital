"""Matched stock dashboard workflow for Linux headless WPE. No sign-in controls, no provider traffic.
Use checked-in mock dashboard suite, including its original 3-second interactability check.
Capture the journal-nav geometry and frame sampling on failure without forcing the click."""
import sys
from pathlib import Path
h=Path(sys.argv[1]).resolve();target=Path(sys.argv[2]).resolve()
s=(h/'tests/smoke.py').read_text();s=s.replace("ROOT=Path(__file__).resolve().parents[1]",f"ROOT=Path({str(target)!r})")
s=s.replace("pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])","pw.webkit.launch(executable_path=pw.webkit.executable_path)").replace('page.wait_for_timeout(700)',"page.locator('body.dashboard-ready').wait_for()")
anchor="    page.locator('#proNav [data-pro='+tab+']').click(timeout=3000)"
assert s.count(anchor)==1
s=s.replace(anchor,"""    try:
        page.locator('#proNav [data-pro='+tab+']').click(timeout=3000)
    except Exception:
        import json
        diag=page.evaluate(""" + "'''t=>{const b=document.querySelector('#proNav [data-pro='+t+']'),r=b.getBoundingClientRect(),st=getComputedStyle(b);const el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {target:t,bodyClass:document.body.className,visibility:document.visibilityState,size:[innerWidth,innerHeight],rect:[r.x,r.y,r.width,r.height],display:st.display,visibilityStyle:st.visibility,disabled:b.disabled,hitTag:el?.tagName,hitId:el?.id,actualUnderPoint:b.contains(el),userAgent:navigator.userAgent};}''',tab)" + """
        print('actionability diagnostic',json.dumps(diag),flush=True)
        raise""")
exec(compile(s,str(h/'tests/smoke.py'),'exec'),{'__name__':'__main__','__file__':str(h/'tests/smoke.py')})
