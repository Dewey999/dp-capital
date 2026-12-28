"""Grok transport for the authenticated research handler. No client prompts."""
from http.client import HTTPSConnection
import json
import re
import time
import uuid

MODEL = 'grok-4.3'
MODELS = (MODEL, 'grok-4.7')
STREAM_BUDGET = 540


class GrokFailure(RuntimeError):
    pass


def request_body(assembled):
    """Consume the same server-built request used by Claude, without its settings."""
    model = assembled.get('model', MODEL)
    if model not in MODELS:
        raise ValueError('Unsupported Grok model')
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
        'model': model, 'store': False, 'stream': True,
        'reasoning': {'effort': 'low'}, 'include': ['no_inline_citations'],
        'input': [{'role': 'system', 'content': assembled['system']},
                  {'role': 'user', 'content': content}],
        'tools': [{'type': 'web_search'}], 'parallel_tool_calls': False,
        'max_turns': assembled['tools'][0]['max_uses'],
        'max_output_tokens': assembled['max_tokens'],
    }


def events(response, sock, deadline):
    """Decode bounded SSE frames. Never forward provider events or private text."""
    total = 0
    lines = []
    while True:
        left = deadline - time.monotonic()
        if left <= 0:
            raise TimeoutError()
        sock.settimeout(left)
        line = response.readline(2_000_001)
        total += len(line)
        if len(line) > 2_000_000 or total > 16_000_000:
            raise GrokFailure('GROK_SIZE')
        if line.startswith(b'data:'):
            lines.append(line[5:].strip())
        if not line.strip() and lines:
            payload = b'\n'.join(lines)
            lines = []
            if payload == b'[DONE]':
                return
            yield json.loads(payload)
        if not line:
            return


def collect(frames):
    """Handle both full terminal output and a usage-only terminal event."""
    messages, fragments, annotations, searches = {}, {}, [], set()
    last = 0
    final = {}
    try:
        for event in frames:
            kind = event.get('type')
            item = event.get('item') or {}
            idx = event.get('output_index', 0)
            if kind == 'response.created':
                yield {'stage':'accepted'}
            elif kind in ('response.output_item.added','response.output_item.done'):
                if item.get('type') == 'web_search_call':
                    searches.add(item.get('id') or idx)
                    yield {'stage':'search','count':len(searches)}
                elif kind.endswith('.done') and item.get('type') == 'message':
                    messages[idx] = item
            elif kind == 'response.output_text.annotation.added':
                annotations.append(event['annotation'])
            elif kind == 'response.output_text.delta':
                fragments.setdefault((idx,event.get('content_index',0)),[]).append(event['delta'])
                if time.monotonic() - last >= 2:
                    yield {'stage':'writing'}
                    last = time.monotonic()
            elif kind == 'response.output_text.done':
                fragments[(idx,event.get('content_index',0))]=[event['text']]
            elif kind in ('response.completed','response.incomplete'):
                final = event['response']
                final.setdefault('status',kind.split('.')[1])
                break
            elif kind in ('error','response.failed'):
                raise GrokFailure('GROK_PROVIDER')
    except (TimeoutError,OSError) as exc:
        if not messages and not fragments:
            raise GrokFailure('GROK_TIMEOUT' if isinstance(exc,TimeoutError) else 'GROK_TRANSPORT') from None
    if not final:
        final = {'status':'incomplete'}
    if not any(x.get('type')=='message' for x in final.get('output') or []):
        final['output'] = [messages[k] for k in sorted(messages)]
        if not messages and fragments:
            text = ''.join(''.join(fragments[k]) for k in sorted(fragments))
            final['output'] = [dict(type='message',role='assistant',
                content=[dict(type='output_text',text=text,annotations=annotations)])]
    # Missing usage cannot establish compliance with the search limit.
    if not final.get('usage'):
        raise GrokFailure('GROK_NO_USAGE')
    return final


def send(key, body):
    deadline = time.monotonic()+STREAM_BUDGET
    connection = HTTPSConnection('api.grok.com', timeout=10)
    try:
        connection.connect()
        sock = connection.sock
        sock.settimeout(STREAM_BUDGET)
        connection.request('POST', '/v1/responses', json.dumps(body).encode(),
                           {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
        response = connection.getresponse()
        if response.status != 200:
            raise GrokFailure('GROK_HTTP_' + str(response.status))
        if 'text/event-stream' not in response.getheader('Content-Type',''):
            return json.loads(response.read(4_000_000))
        return (yield from collect(events(response,sock,deadline)))
    except TimeoutError:
        raise GrokFailure('GROK_TIMEOUT') from None
    except GrokFailure:
        raise
    except Exception:
        raise GrokFailure('GROK_TRANSPORT') from None
    finally:
        connection.close()


def billing(usage):
    """Keep integer provider units. Never approximate prices from token counts."""
    def number(obj, field):
        n = obj.get(field) if isinstance(obj, dict) else None
        if isinstance(n, str) and re.fullmatch(r'[0-9]{1,16}', n):
            n = int(n)
        return n if type(n) is int and 0 <= n <= 9007199254740991 else None

    ticks = number(usage, 'cost_in_usd_ticks')
    if ticks is None:
        nano = number(usage, 'cost_in_nano_usd')
        if nano is not None and nano <= 900719925474099:
            ticks = nano * 10
    fields = {
        'cost_in_usd_ticks': ticks,
        'cached_tokens': number(usage.get('input_tokens_details'), 'cached_tokens'),
        'reasoning_tokens': number(usage.get('output_tokens_details'), 'reasoning_tokens'),
        'context_input_tokens': number(usage.get('context_details'), 'input_tokens'),
    }
    return {k:v for k,v in fields.items() if v is not None}


def normalize(response, limit):
    """Translate provider evidence into the existing research parser's input."""
    truncated = (response.get('status')=='incomplete' and
                 (response.get('incomplete_details') or {}).get('reason')=='max_output_tokens')
    if response.get('status') != 'completed' and not truncated:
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
    return {'stop_reason': 'max_tokens' if truncated else 'end_turn',
            'content': [dict(type='web_search_tool_result', content=list(sources.values())),
                        dict(type='text', text=''.join(texts))],
            'usage': dict(**billing(usage), input_tokens=usage['input_tokens'], output_tokens=usage['output_tokens'],
                          server_tool_use=dict(web_search_requests=count))}


def credentials(data):
    key = data.get('grokKey')
    if (set(data) != {'explicitResearch', 'model', 'grokKey', 'context', 'referenceQuote'}
            or data['explicitResearch'] is not True or data['model'] not in MODELS
            or not isinstance(key, str) or not re.fullmatch(r'xai-[!-~]{8,508}', key)):
        raise ValueError('Use an xAI key and explicitly request Grok research.')
    return data['model'], key


def complete(key, assembled, uid=None):
    body = request_body(assembled)
    if uid:
        # Stable per-account routing hint only. Never send the raw UID or previous reports.
        body['prompt_cache_key'] = str(uuid.uuid5(uuid.NAMESPACE_URL, 'dp-capital/grok/v1/'+uid))
    try:
        raw = yield from send(key, body)
        return normalize(raw, body['max_turns'])
    except GrokFailure:
        raise
    except Exception:
        raise GrokFailure('GROK_INCOMPLETE') from None


def stream(research, data, uid):
    # The generator remains inside the authenticated HTTP response. Closing it
    # also closes the provider connection and releases the existing user lock.
    job = research.run_stream(data,uid,grok=True)
    try:
        while True:
            try:
                progress = next(job)
            except StopIteration as done:
                result = done.value
                if result.get('referenceStatus') != 'verified':
                    yield json.dumps({'code':'GROK_REFERENCE'})+'\n'
                else:
                    yield json.dumps({'result':result},allow_nan=False)+'\n'
                return
            yield json.dumps(progress)+'\n'
    except GrokFailure as exc:
        yield json.dumps({'code':str(exc)})+'\n'
    except Exception:
        yield json.dumps({'code':'GROK_INVALID'})+'\n'
    finally:
        job.close()


def check_access(data):
    """Metadata only. Never return provider payloads or follow redirects."""
    key, model = data.get('grokKey'), data.get('model')
    if (set(data) != {'grokKey', 'model'} or model not in MODELS
            or not isinstance(key, str) or not re.fullmatch(r'xai-[!-~]{8,508}', key)):
        raise ValueError('Invalid Grok connection request.')
    conn = HTTPSConnection('api.grok.com', timeout=10)
    try:
        conn.request('GET', '/v1/models', headers={'Authorization': 'Bearer ' + key})
        reply = conn.getresponse()
        if reply.status in (401, 403):
            return {'verified': False, 'reason': 'access'}
        if reply.status != 200:
            raise RuntimeError()
        rows = json.loads(reply.read(1048576))['data']
        if not isinstance(rows, list):
            raise ValueError()
        for row in rows:
            aliases = row.get('aliases')
            if row.get('id') == model or (isinstance(aliases, list) and model in aliases):
                return {'verified': True, 'model': model}
        return {'verified': False, 'reason': 'model'}
    except Exception:
        raise RuntimeError('Grok model check unavailable.') from None
    finally:
        conn.close()
