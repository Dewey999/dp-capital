"""Offline synthetic Journal pagination diagnostic; does not change a test result or app. See Isolated-fixture-reproduction.md."""
import os,sys,json
from pathlib import Path
base=Path(__file__).with_name('offline-features.py'); boot=base.read_text().split('root=Path(sys.argv[1]).resolve();name=sys.argv[2]')[0];exec(compile(boot,str(base),'exec'))
root=Path(sys.argv[1]).resolve();source=root/'tests/smoke_journal_notes.py'; marker="    page.get_by_role('button',name='Load more').click()";s=source.read_text();assert s.count(marker)==1
new='''
    import json
    list_target=page.locator('.dp-note').first.locator('..')
    state="""e=>({titles:[...e.querySelectorAll('.dp-note-top strong')].map(x=>x.textContent),button:e.lastElementChild?.tagName==='BUTTON',scroll:e.scrollTop,height:e.clientHeight,total:e.scrollHeight})"""
    pre=list_target.evaluate(state)
    page.evaluate("""()=>{const e=document.querySelector('.dp-note').parentElement;window.jpEvents=[];for(const event of ['scroll','click']) e.addEventListener(event,ev=>jpEvents.push({event,trusted:ev.isTrusted,target:ev.target.tagName,scroll:e.scrollTop,height:e.clientHeight,total:e.scrollHeight,count:e.querySelectorAll('.dp-note').length,last:e.lastElementChild?.tagName}),{capture:true});}""")
    error=None
    try:
        page.get_by_role('button',name='Load more').click()
    except Exception as ex:
        error=type(ex).__name__
    post=list_target.evaluate(state);events=page.evaluate('jpEvents')
    print(json.dumps({'before':pre,'after':post,'events':events,'originalClickError':error,'errors':errors,'completeExpectedNotes':sorted(post['titles'])==sorted('Note '+str(i) for i in range(25))}));browser.close()
'''
exec(compile(s.split(marker)[0]+new,str(source),'exec'),{'__file__':str(source),'__name__':'__main__'})
