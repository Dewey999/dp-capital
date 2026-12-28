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
    assert body['stream'] and not body['store'] and body['reasoning']=={'effort':'low'}
    yield {'stage':'accepted'}
    return dict(status='completed',usage=dict(input_tokens=30,output_tokens=100,cost_in_usd_ticks=1234567890,input_tokens_details=dict(cached_tokens=10),output_tokens_details=dict(reasoning_tokens=5),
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
           auth=Mock(),policy=Mock(),Response=lambda body,status,**kw:(status,json.loads(body) if isinstance(body,str) else body))
env['policy'].permitted.return_value=True
exec(compile(ast.Module(body=[handler],type_ignores=[]),'handler','exec'),env)
def call(data,uid='user',path='grok-research',signed=True):
    env['auth'].verify_id_token.return_value={'uid':uid}
    headers={'Origin':env['ALLOWED_ORIGIN']}
    if signed:headers['Authorization']='Bearer mock'
    if path=='grok-research' and 'checkOnly' not in data:
        data={**data,'streamTrial':True}
    status,out = env['dpProApi'](SimpleNamespace(headers=headers,path=path,method='POST',
        content_length=500,get_json=lambda **kw:data))

    if isinstance(out,dict):return status,out
    frames=[json.loads(line) for line in out]
    assert all(set(frame) <= {'stage','count','code','result'} for frame in frames)
    end=frames[-1]
    return status,end.get('result',end)

assert call({'checkOnly':True})==(200,{'grokVersion':4,'stream':True,'billing':True,'models':['grok-4.3','grok-4.7']})
assert call({'checkOnly':True},signed=False)[0]==401
assert call(xai,signed=False)[0]==401
for change in [dict(model='grok-unknown'),dict(useSavedCredentials=True),dict(claudeKey='mixed'),dict(explicitResearch=False),
               dict(referenceQuote={**quote,'symbol':'XYZ'}),dict(referenceQuote={**quote,'asOf':'2026-12-23T14:00:00.000Z'})]:
    status,bad=call({**xai,**change})
    assert status==400 or bad.get('code')=='GROK_INVALID'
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
assert g['usage']['cost_in_usd_ticks']==1234567890 and g['usage']['cached_tokens']==10 and g['usage']['reasoning_tokens']==5
assert 'cost_in_usd_ticks' not in c['usage'] and 'prompt_cache_key' not in a
assert 'prompt_cache_key' in b and 'user' not in b['prompt_cache_key']
assert g['report']==c['report'] and g['report']['strikeLevels']['put']['balanced']==95
assert g['report']['sources'][0]['url']==url
assert grok.send.call_count==research.OPENER.open.call_count==1
assert g['model']==b['model']=='grok-4.3'
status,standard=call({**xai,'model':'grok-4.7'},'other-model')
standard_body=grok.send.call_args.args[1]
assert status==200 and standard['model']==standard_body['model']=='grok-4.7'
assert standard_body['input']==b['input'] and standard['report']==g['report']
assert grok.send.call_count==2
context['expiration']='2026-12-28'
for data,path in [(xai,'grok-research'),(claude,'advanced-research')]:
    status,r=call(data,path,path)
    assert status==200 and r['report']['strikeLevels']['status']=='horizon-mismatch'
report['referencePrice']=101
status,r=call(xai,'mismatch')
assert r=={'code':'GROK_REFERENCE'}
grok.send.side_effect=grok.GrokFailure('GROK_TIMEOUT')
assert call(xai,'timeout')==(200,{'code':'GROK_TIMEOUT'})
assert not research._active
print('Passed authenticated routing, isolation, cooldown, prompt equality, evidence, reference and expiry checks')

if (root/'account_vault.py').exists():
    import os
    sys.modules['policy']=SimpleNamespace(PROJECT='mock')
    import account_vault as av
    os.environ.update(DP_ACCOUNT_VAULT_ENABLED='true',DP_ACCOUNT_VAULT_PILOT_UIDS='first,second')
    env['account_vault']=av
    records={}
    store=Mock()
    store.load.side_effect=lambda uid,p:records.get((uid,p))
    store.save.side_effect=lambda uid,p,d: (records.update({(uid,p):d}) or {'saved':True})
    store.forget.side_effect=lambda uid,p: (records.pop((uid,p),None) and {'saved':False})
    av.store=lambda:store
    save={'provider':'grok','credentials':{'grokKey':xai['grokKey']}}
    assert call(save,'first','vault-save')==(200,{'saved':True})
    assert call(save,'unknown','vault-save')[0]!=200
    assert call({'provider':'grok','credentials':{'claudeKey':'wrong'}},'first','vault-save')[0]==400
    probe={'checkOnly':True,'useSavedCredentials':True}
    assert call(probe,'first')[0]==200
    assert call(probe,'second')[0]==400
    assert call({**probe,'claudeKey':'wrong'},'first')[0]==400
    connection=Mock()
    grok.HTTPSConnection=Mock(return_value=connection)
    reply=connection.getresponse.return_value
    reply.status=200
    reply.read.return_value=b'{"data":[{"id":"other","aliases":["grok-4.3"]}]}'
    test=dict(model='grok-4.3',useSavedCredentials=True)
    assert call(test,'second','grok-connect')[0]==400
    assert call(test,'first','grok-connect',signed=False)[0]==401
    assert not connection.request.called
    assert call(test,'first','grok-connect')==(200,{'verified':True,'model':'grok-4.3'})
    assert connection.request.call_args.args==('GET','/v1/models')
    reply.status=401
    assert call(test,'first','grok-connect')==(200,{'verified':False,'reason':'access'})
    report['referencePrice']=100
    grok.send.side_effect=response
    saved={**xai,'useSavedCredentials':True}
    del saved['grokKey']
    status,result=call(saved,'first')
    assert status==200 and result.get('provider')=='grok' and xai['grokKey'] not in json.dumps(result)
    assert call({'provider':'grok'},'first','vault-forget')==(200,{'saved':False})
    assert call(probe,'first')[0]==400
    print('Passed server-side Grok save, resolution, isolation and removal checks')
