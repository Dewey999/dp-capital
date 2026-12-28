"""Patch a local copy of a reviewed function export. Never deploy or edit the source."""
import argparse
from hashlib import sha256
from pathlib import Path
import shutil
import textwrap

MAINS = {
    '59b480776b25ec7a210cc70d99de7e22c0b2b0b202a6fb6b0c29a3a4a7f7f458',
    'aaac37f26d5446ff5a110344595f268e828739121bf502845fc20d5e4c636285',
}
RESEARCH = 'd84bb52963eb8574cc236aecbdc19aaf3a8b24a072db6c6bba221628e97a6d9c'


def install(source, destination):
    source, destination = source.resolve(), destination.resolve()
    if destination.exists() or source in destination.parents or (source/'grok_research.py').exists():
        raise ValueError('Use a new output directory outside the original export.')
    main = (source/'main.py').read_bytes()
    research = (source/'research.py').read_bytes()
    if sha256(main).hexdigest() not in MAINS or sha256(research).hexdigest() != RESEARCH:
        raise ValueError('Unreviewed backend revision. Review before patching.')
    main = main.decode().replace("'advanced-research','claude-connect'", "'advanced-research','claude-connect','grok-research'")
    anchor = "        if not isinstance(data,dict):raise ValueError('Invalid request.')"
    main = main.replace(anchor, anchor + """
        if path=='grok-research':
            import grok_research
            if data=={'checkOnly':True}:
                return result(200,{'grokVersion':4,'stream':True,'billing':True,'models':list(grok_research.MODELS)})
            if data.pop('streamTrial',False) is not True:
                raise ValueError('Streaming client required.')
            grok_research.credentials(data)
            return Response(grok_research.stream(research,data,uid),status=200,
                            content_type='application/x-ndjson',headers=headers)
        if 'grokKey' in data:raise ValueError('Wrong credential type.')""")
    assert main.count("'grok-research'") == 2
    code = research.decode()
    start = code.index('def run(data,uid):')
    validate = code.index("    if data.get('explicitResearch')", start)
    original = code[code.index('\n', start)+1:validate]
    code = code[:start] + """def run(data,uid):
    job=run_stream(data,uid,grok=False)
    try:
        next(job)
        raise RuntimeError('Unexpected provider event.')
    except StopIteration as done:
        return done.value
    finally:
        job.close()

def run_stream(data,uid,*,grok):
    if grok:
        import grok_research
        model,key=grok_research.credentials(data)
        context=data['context']
    else:
""" + textwrap.indent(original,'    ') + code[validate:]
    start = code.index('        req=urllib.request.Request', start)
    end = code.index('        parsed=parse_response', start)
    code = code[:start] + """        if grok:
            r=yield from grok_research.complete(key,body,uid)
        else:
""" + textwrap.indent(code[start:end],'    ') + code[end:]
    code = code.replace('        return {**reference_meta,','        result={**reference_meta,')
    end = code.index('    finally:',end)
    code = code[:end] + """        if grok:
            result['provider']='grok'
            for field in ('cost_in_usd_ticks','cached_tokens','reasoning_tokens','context_input_tokens'):
                if field in usage:result['usage'][field]=usage[field]
            if report.get('partial'):
                report['summary']='Partial Grok output. Missing findings are unverified.'
        return result
""" + code[end:]
    adapter = Path(__file__).with_name('grok_research.py').read_text()
    files = {'main.py':main, 'research.py':code, 'grok_research.py':adapter}
    for name, content in files.items():
        compile(content, name, 'exec')
    shutil.copytree(source,destination,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
    for name, content in files.items():
        (destination/name).write_text(content)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('destination',type=Path)
    install(**vars(parser.parse_args()))
