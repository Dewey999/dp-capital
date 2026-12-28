"""Offline verification. Run separately for each patched function directory."""
import ast
import datetime as dt
import json
from pathlib import Path
import sys
from types import SimpleNamespace
from unittest.mock import Mock

root = Path(sys.argv[1]).resolve()
sys.path.insert(0,str(root))
import research
import grok_research as grok

if not __debug__:
    raise RuntimeError('Run without -O')
now = dt.datetime(2026,12,23,15,tzinfo=dt.timezone.utc)
class Frozen(dt.datetime):
    @classmethod
    def now(cls,tz=None):
        return now if tz else now.replace(tzinfo=None)

research.datetime = Frozen
research.ny_day = lambda:now.date()
quote = dict(symbol='ABC',price=100,asOf='2026-12-23T14:59:59.000Z',
             source='Finnhub stock trade',session='regular')
context = dict(ticker='ABC',dte=4,expiration='2026-12-27',private='excluded')
shared = dict(context=context,referenceQuote=quote,explicitResearch=True)
claude = dict(shared,model='claude-sonnet-5-6',claudeKey='synthetic-claude')
xai = dict(shared,model=grok.MODEL,grokKey='xai-synthetic-key')
url = 'https://example.test/news'
report = dict(headline='Example',outlook='Neutral',newsStatus='Unavailable',
              referencePrice=100,referenceAsOf=quote['asOf'],
              strikeLevels=dict(referencePrice=100,put=dict(conservative=90,balanced=95,aggressive=98),
                                call=dict(conservative=110,balanced=105,aggressive=102)))
class Reply:
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def read(self,*args):
        return json.dumps(dict(stop_reason='end_turn',content=[
            dict(type='web_search_tool_result',content=[dict(type='web_search_result',url=url,title='News')]),
            dict(type='text',text=json.dumps(report))])).encode()

def response(key,body):
    assert key==xai['grokKey']
    return dict(status='completed',usage=dict(input_tokens=30,output_tokens=100,
        server_side_tool_usage_details=dict(web_search_calls=2)),output=[
        dict(type='message',role='assistant',content=[dict(type='output_text',text=json.dumps(report),
            annotations=[dict(type='url_citation',url=url,title='News')])])])

research.OPENER = Mock()
research.OPENER.open.return_value = Reply()
grok.send = Mock(side_effect=response)
# Use the actual HTTP handler with local fakes for auth, Flask and unrelated services.
handler = next(n for n in ast.parse((root/'main.py').read_text()).body
               if isinstance(n,ast.FunctionDef) and n.name=='dpProApi')
vault = Mock(VAULT_ROUTES=())
vault.resolve.side_effect = lambda path,data,uid:data
env = dict(research=research,account_vault=vault,json=json,ALLOWED_ORIGIN='https://example.test',
           auth=Mock(),policy=Mock(),Response=lambda body,status,**kw:(status,json.loads(body)))
env['policy'].permitted.return_value=True
exec(compile(ast.Module(body=[handler],type_ignores=[]),'handler','exec'),env)
def call(data,uid='user',path='grok-research',signed=True):
    env['auth'].verify_id_token.return_value={'uid':uid}
    headers={'Origin':env['ALLOWED_ORIGIN']}
    if signed:headers['Authorization']='Bearer mock'
    return env['dpProApi'](SimpleNamespace(headers=headers,path=path,method='POST',
        content_length=500,get_json=lambda **kw:data))

assert call({'checkOnly':True})==(200,{'grokVersion':2,'readTimeout':260})
assert call({'checkOnly':True},signed=False)[0]==401
assert call(xai,signed=False)[0]==401
for change in [dict(useSavedCredentials=True),dict(claudeKey='mixed'),dict(explicitResearch=False),
               dict(referenceQuote={**quote,'symbol':'XYZ'}),dict(referenceQuote={**quote,'asOf':'2026-12-23T14:00:00.000Z'})]:
    assert call({**xai,**change})[0]==400
assert not grok.send.called and not vault.resolve.called
status,g=call(xai)
assert status==200,g
assert call(claude,path='advanced-research')[0]==400
status,c=call(claude,'other','advanced-research')
assert status==200,c
a=json.loads(research.OPENER.open.call_args.args[0].data)
b=grok.send.call_args.args[1]
assert b['input']==[dict(role='system',content=a['system']),*a['messages']]
assert all(x not in str(b) for x in ('excluded',claude['claudeKey'],xai['grokKey']))
assert g['referenceStatus']=='verified' and g['provider']=='grok'
assert g['report']==c['report'] and g['report']['strikeLevels']['put']['balanced']==95
assert g['report']['sources'][0]['url']==url
assert grok.send.call_count==research.OPENER.open.call_count==1
context['expiration']='2026-12-28'
for data,path in [(xai,'grok-research'),(claude,'advanced-research')]:
    status,r=call(data,path,path)
    assert status==200 and r['report']['strikeLevels']['status']=='horizon-mismatch'
report['referencePrice']=101
status,r=call(xai,'mismatch')
assert status!=200 or r['referenceStatus']=='mismatch'
grok.send.side_effect=grok.GrokFailure('GROK_TIMEOUT')
assert call(xai,'timeout')==(504,{'code':'GROK_TIMEOUT'})
assert not research._active
print('Passed authenticated routing, isolation, cooldown, prompt equality, evidence, reference and expiry checks')
