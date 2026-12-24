"""Additional offline keyboard variation of the synthetic Notes suite. Does not replace the original pointer test."""
from pathlib import Path
import sys
base=Path(__file__).with_name('offline-features.py');boot=base.read_text().split('root=Path(sys.argv[1]).resolve();name=sys.argv[2]')[0];exec(compile(boot,str(base),'exec'))
root=Path(sys.argv[1]).resolve();source=root/'tests/smoke_journal_notes.py';s=source.read_text();old="    page.get_by_role('button',name='Load more').click()";assert s.count(old)==1
s=s.replace(old,"""    page.get_by_role('button',name='Load more').evaluate('(e)=>e.focus({preventScroll:true})')
    page.keyboard.press('Enter')
    page.wait_for_function('document.querySelectorAll(\".dp-note\").length===25')
    assert sorted(page.locator('.dp-note-top strong').all_text_contents())==sorted('Note '+str(i) for i in range(25))
    print('Keyboard pagination showed all 25 exact original notes; evaluating the unchanged downstream assertions.',flush=True)""")
exec(compile(s,str(source),'exec'),{'__file__':str(source),'__name__':'__main__'})
