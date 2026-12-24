"""Two tabs, same browser context, independently routed offline sockets.
This intentionally does not share a connection or change stream budgets."""
from pathlib import Path
import os
p=Path(__file__).with_name('replay.py')
s=p.read_text().split('with sync_playwright() as pw:')[0]
exec(s.replace('browser.new_page(viewport={\'width\':1540,\'height\':950},device_scale_factor=float(os.getenv(\'DPR\',\'1\')))', 'browser.new_page()'))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    context=browser.new_context()
    first,second=[measure(context,root) for _ in range(2)]
    for i,(page,session,errors,req) in enumerate([first,second]):
        page.evaluate("""i=>{
          document.documentElement.dataset.watch='on'; watchlist=['SPY','QQQ','T'+i];dpStreamTick();
          window.sendTrade=(n,p)=>finnSocket.onmessage({data:JSON.stringify({type:'trade',data:[{s:'SPY',p,t:Date.now()+n}]})});
          sendTrade(250,200+i);
        }""",i)
    for i,(page,session,errors,req) in enumerate([first,second]):
        page.bring_to_front()
        page.wait_for_function("i=>watchRows.get('SPY')?.quote?.price===200+i",arg=i,timeout=4000)
        page.evaluate("sendTrade(100,50)")
        page.wait_for_timeout(100)
        assert page.evaluate("quotes.SPY.price")==200+i
        page.context.set_offline(True)
        page.wait_for_timeout(150)
        page.context.set_offline(False)
        page.evaluate('sendTrade(401,300+'+str(i)+')')
        page.wait_for_function("i=>watchRows.get('SPY')?.quote?.price===300+i",arg=i,timeout=4000)
        assert not errors,errors
    assert first[0].evaluate('quotes.SPY.price')==300
    print('PASS two same-context pages, out-of-order rejection, offline/online toggle, independent replay prices')
    browser.close()
