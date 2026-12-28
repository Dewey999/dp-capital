"""Grok transport for the authenticated research handler. No client prompts."""
from http.client import HTTPSConnection
import json
import re

MODEL = 'grok-4.7'
# The production function allows 300 seconds. Reserve time for validation and delivery.
READ_TIMEOUT = 260


class GrokFailure(RuntimeError):
    pass


def request_body(assembled):
    """Consume the same server-built request used by Claude, without its settings."""
    messages = assembled['messages']
    if len(messages) != 1 or messages[0]['role'] != 'user':
        raise ValueError('Expected a single research request')
    content = messages[0]['content']
    if isinstance(content, list):
        if len(content) != 1 or content[0]['type'] != 'text':
            raise ValueError('Expected one text block')
        content = content[0]['text']
    if not all(isinstance(x, str) and x for x in (assembled['system'], content)):
        raise ValueError('Missing research prompt')
    return {
        'model': MODEL, 'store': False,
        'input': [{'role': 'system', 'content': assembled['system']},
                  {'role': 'user', 'content': content}],
        'tools': [{'type': 'web_search'}], 'parallel_tool_calls': False,
        'max_turns': assembled['tools'][0]['max_uses'],
        'max_output_tokens': assembled['max_tokens'],
    }


def send(key, body):
    connection = HTTPSConnection('api.grok.com', timeout=10)
    try:
        connection.connect()
        connection.sock.settimeout(READ_TIMEOUT)
        connection.request('POST', '/v1/responses', json.dumps(body).encode(),
                           {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
        response = connection.getresponse()
        if response.status != 200:
            raise GrokFailure('GROK_HTTP_' + str(response.status))
        return json.loads(response.read(4_000_000))
    except TimeoutError:
        raise GrokFailure('GROK_TIMEOUT') from None
    except GrokFailure:
        raise
    except Exception:
        raise GrokFailure('GROK_TRANSPORT') from None
    finally:
        connection.close()


def normalize(response, limit):
    """Translate provider evidence into the existing research parser's input."""
    if response.get('status') != 'completed':
        raise ValueError('Incomplete Grok response')
    usage = response['usage']
    count = (usage.get('server_side_tool_usage_details') or {}).get('web_search_calls')
    if count is None:
        # Web search is the only enabled server tool. Never infer usage from links.
        count = usage.get('num_server_side_tools_used')
    if type(count) is not int or not 1 <= count <= limit:
        raise ValueError('Unverified search usage')
    sources, texts = {}, []
    for item in response['output']:
        if item.get('type') != 'message' or item.get('role') != 'assistant':
            continue
        for block in item['content']:
            if block.get('type') != 'output_text':
                continue
            texts.append(block['text'])
            for citation in block.get('annotations') or []:
                url = citation.get('url', '')
                if citation.get('type') == 'url_citation' and url.startswith('https://'):
                    sources[url] = dict(type='web_search_result', url=url,
                                        title=citation.get('title') or url)
    if not texts:
        raise ValueError('Missing Grok report')
    return {'stop_reason': 'end_turn',
            'content': [dict(type='web_search_tool_result', content=list(sources.values())),
                        dict(type='text', text=''.join(texts))],
            'usage': dict(input_tokens=usage['input_tokens'], output_tokens=usage['output_tokens'],
                          server_tool_use=dict(web_search_requests=count))}


def credentials(data):
    key = data.get('grokKey')
    if (set(data) != {'explicitResearch', 'model', 'grokKey', 'context', 'referenceQuote'}
            or data['explicitResearch'] is not True or data['model'] != MODEL
            or not isinstance(key, str) or not re.fullmatch(r'xai-[!-~]{8,508}', key)):
        raise ValueError('Use an xAI key and explicitly request Grok research.')
    return MODEL, key


def complete(key, assembled):
    body = request_body(assembled)
    try:
        return normalize(send(key, body), body['max_turns'])
    except GrokFailure:
        raise
    except Exception:
        raise GrokFailure('GROK_INCOMPLETE') from None
