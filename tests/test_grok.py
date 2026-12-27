import unittest
from unittest.mock import patch
from integrations import grok_research as grok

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
        send.return_value = self.response
        model, key = grok.credentials(self.data)
        self.assertEqual(model, grok.MODEL)
        result = grok.complete(key, self.body)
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
