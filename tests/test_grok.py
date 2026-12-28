import unittest
from unittest.mock import patch
from integrations import grok_research as grok

def finish(generator):
    while True:
        try:
            next(generator)
        except StopIteration as done:
            return done.value


def terminal(response):
    yield {'stage':'accepted'}
    return response


class GrokTests(unittest.TestCase):
    def setUp(self):
        self.body = dict(system='Shared instructions with timestamped price',
                         messages=[dict(role='user', content='{"ticker":"ABC"}')],
                         tools=[dict(max_uses=3)], max_tokens=4000)
        self.data = dict(explicitResearch=True, grokKey='xai-synthetic-test-key', model=grok.MODEL,
                         context={'ticker':'ABC'}, referenceQuote={'price':10})
        self.response = dict(status='completed', usage=dict(input_tokens=10, output_tokens=50,
            server_side_tool_usage_details=dict(web_search_calls=2)), output=[
            dict(type='message', role='assistant', content=[dict(type='output_text', text='{}',
            annotations=[dict(type='url_citation', url='https://example.test')])])])

    def test_prompt_and_limits(self):
        body = grok.request_body(self.body)
        self.assertEqual(body['input'][0]['content'], self.body['system'])
        self.assertEqual(body['input'][1:], self.body['messages'])
        self.assertFalse(body['store'])
        self.assertEqual(body['max_turns'], 3)
        self.assertEqual(body['max_output_tokens'], 4000)
        self.assertNotIn(self.data['grokKey'], str(body))

    @patch.object(grok, 'send')
    def test_run(self, send):
        send.return_value = terminal(self.response)
        model, key = grok.credentials(self.data)
        self.assertEqual(model, grok.MODEL)
        result = finish(grok.complete(key, self.body))
        send.assert_called_once_with(key, grok.request_body(self.body))
        self.assertEqual(result['usage']['server_tool_use']['web_search_requests'], 2)
        self.assertIn('https://example.test', str(result['content']))

    def test_reject_mixed_and_implicit_requests(self):
        for extra in [dict(claudeKey='wrong'), dict(explicitResearch=False), dict(model='other'),
                      dict(grokKey='sk-ant-synthetic'), dict(useSavedCredentials=True)]:
            with self.assertRaises(ValueError):
                grok.credentials({**self.data, **extra})

    def test_reject_excess_searches(self):
        with self.assertRaises(ValueError):
            grok.normalize(self.response,1)

    @patch.object(grok,'HTTPSConnection')
    def test_slow_response_and_timeout_never_replay(self, connection):
        import json
        client=connection.return_value
        reply=client.getresponse.return_value
        reply.status=200
        reply.getheader.return_value='application/json'
        reply.read.return_value=json.dumps(self.response).encode()
        def delayed():
            if client.sock.settimeout.call_args.args[0] < 300:
                raise TimeoutError()
            return reply
        client.getresponse.side_effect=delayed
        finish(grok.complete(self.data['grokKey'], self.body))
        client.sock.settimeout.assert_called_once_with(540)
        client.request.assert_called_once()
        client.reset_mock()
        client.getresponse.side_effect=TimeoutError()
        with self.assertRaisesRegex(grok.GrokFailure,'GROK_TIMEOUT'):
            finish(grok.complete(self.data['grokKey'],self.body))
        client.request.assert_called_once()
        client.close.assert_called_once()

    def test_optional_usage_detail(self):
        usage=self.response['usage']
        del usage['server_side_tool_usage_details']
        usage['num_server_side_tools_used']=2
        self.assertEqual(grok.normalize(self.response,3)['usage']['server_tool_use']['web_search_requests'],2)

    @patch.object(grok,'HTTPSConnection')
    def test_streamed_message_with_usage_only_terminal(self,connection):
        import io,json
        reply=connection.return_value.getresponse.return_value
        reply.status=200
        reply.getheader.return_value='text/event-stream; charset=utf-8'
        frames=[dict(type='response.created'),
                dict(type='response.reasoning_summary_text.delta',delta='private'),
                dict(type='response.output_item.added',item=dict(type='web_search_call',id='a')),
                dict(type='response.output_text.delta',delta='{}'),
                dict(type='response.output_item.done',item=self.response['output'][0]),
                dict(type='response.completed',response=dict(usage=self.response['usage']))]
        reply.readline.side_effect=io.BytesIO(b''.join(
            b'data: '+json.dumps(f).encode()+b'\r\n\r\n' for f in frames)).readline
        job=grok.complete(self.data['grokKey'],self.body)
        self.assertEqual(next(job),{'stage':'accepted'})
        self.assertEqual(next(job),{'stage':'search','count':1})
        self.assertEqual(next(job),{'stage':'writing'})
        self.assertIn('example.test',str(finish(job)))
        connection.return_value.request.assert_called_once()
        body=json.loads(connection.return_value.request.call_args.args[2])
        self.assertTrue(body['stream'])
        self.assertEqual(body['reasoning'],{'effort':'low'})
        self.assertFalse(body['store'])

    def test_no_unverified_recovery(self):
        with self.assertRaisesRegex(grok.GrokFailure,'GROK_NO_USAGE'):
            finish(grok.collect([dict(type='response.output_text.delta',delta='{}')]))
        self.response.update(status='incomplete',incomplete_details={'reason':'max_output_tokens'})
        self.assertEqual(grok.normalize(self.response,3)['stop_reason'],'max_tokens')

    def test_billing_metadata(self):
        self.assertEqual(grok.billing({}),{})
        self.assertEqual(grok.billing({'cost_in_usd_ticks':True,'input_tokens_details':None}),{})
        self.assertEqual(grok.billing({'cost_in_usd_ticks':0,'cost_in_nano_usd':7}),{'cost_in_usd_ticks':0})
        self.assertEqual(grok.billing({'cost_in_nano_usd':123}),{'cost_in_usd_ticks':1230})
        self.assertEqual(grok.billing({'cost_in_usd_ticks':'101','context_details':{'input_tokens':500}}),
                         {'cost_in_usd_ticks':101,'context_input_tokens':500})

    @patch.object(grok,'send')
    def test_cache_routing(self,send):
        keys=[]
        for uid in ['alpha','beta','alpha']:
            send.return_value=terminal(self.response)
            finish(grok.complete(self.data['grokKey'],self.body,uid))
            keys.append(send.call_args.args[1]['prompt_cache_key'])
        self.assertEqual(keys[0],keys[2])
        self.assertNotEqual(keys[0],keys[1])
