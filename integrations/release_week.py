"""Update the two existing Gen2 HTTP functions, retaining their active sources."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
REGION = 'us-central1'
NAMES = ('dpCapitalV1Api', 'dpCapitalVaultPilot')


def check(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def command(*args):
    return subprocess.check_output(args, text=True, stderr=subprocess.PIPE).strip()


def describe(name):
    obj = json.loads(command('gcloud', 'functions', 'describe', name, *flags, '--format=json'))
    check(obj['state'] == 'ACTIVE' and obj['environment'] == 'GEN_2', 'Expected active Gen2 function')
    check(obj['name'].split('/')[-1] == name and not obj.get('eventTrigger'), 'Unexpected function')
    b, s = obj['buildConfig'], obj['serviceConfig']
    check(b['runtime'].startswith('python') and s.get('revision'), 'Unexpected runtime or revision')
    service = s['service'].split('/')[-1]
    check(service == name.lower(), 'Unexpected backing service')
    status = json.loads(command('gcloud','run','services','describe',service,'--project',project,
                                '--region',REGION,'--format=json(status.traffic)'))['status']
    check(any(x.get('revisionName') == s['revision'] and x.get('percent') == 100
              for x in status['traffic']), 'Traffic split or revision mismatch')
    return obj


def manifest(root):
    return {p.relative_to(root).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in root.rglob('*') if p.is_file()}


def download(obj, root):
    b = obj['buildConfig']
    loc = b.get('sourceProvenance',{}).get('resolvedStorageSource') or b['source']['storageSource']
    uri = 'gs://' + loc['bucket'] + '/' + loc['object']
    if loc.get('generation'):
        uri += '#' + str(loc['generation'])
    archive = root.with_suffix('.zip')
    command('gcloud','storage','cp',uri,str(archive),'--project',project,'--quiet')
    with zipfile.ZipFile(archive) as z:
        for f in z.infolist():
            p = Path(f.filename)
            check(not p.is_absolute() and '..' not in p.parts and (f.external_attr >> 28) != 10,
                  'Unexpected archive member')
        z.extractall(root)
    check((root/'main.py').is_file() and (root/'market.py').is_file(), 'Unexpected source layout')
    return manifest(root)


def stable(obj):
    b,s = obj['buildConfig'],obj['serviceConfig']
    return (b['entryPoint'],b['runtime'],s.get('uri'),s.get('serviceAccountEmail'),
            s.get('ingressSettings'),s.get('secretEnvironmentVariables'),s.get('secretVolumes'),
            {k:v for k,v in s.get('environmentVariables',{}).items() if k!='K_REVISION'})


def run():
    targets = []
    for name in NAMES:
        d = work/name
        d.mkdir()
        obj = describe(name)
        rev = obj['serviceConfig']['revision']
        (d/'revision.txt').write_text(rev+'\n')
        print(name, 'baseline', rev, flush=True)
        files = download(obj,d/'original')
        src = d/'candidate'
        shutil.copytree(d/'original',src)
        main = (src/'main.py').read_text()
        check('intraday' in main and 'fetch_intraday(data' in main and 'chartVersion' in main,
              'Review intraday routing')
        if 'weekly_bars.py' in files:
            check((src/'weekly_bars.py').read_bytes()==(HERE/'weekly_bars.py').read_bytes()
                  and 'week-v1' in (src/'market.py').read_text(), 'Different weekly adapter already present')
        else:
            command(sys.executable,'-B',str(HERE/'install_week.py'),str(src))
        # Run the mock against the candidate directory, never against a sibling module.
        command(sys.executable,'-B','-c',
                "import sys,runpy; sys.path.insert(0,sys.argv.pop(1)); runpy.run_path(sys.argv.pop(1),run_name='__main__')",
                str(src),str(HERE/'test_week.py'))
        updated = manifest(src)
        if updated == files:
            print(name,'already patched and verified')
            continue
        check({k for k in set(files)|set(updated) if files.get(k)!=updated.get(k)}
              == {'market.py','weekly_bars.py'},'Unexpected file changes')
        targets.append((name,d,obj,updated))
        print(name,'preflight passed',flush=True)
    ignore = work/'empty.ignore'
    ignore.write_text('')
    for name,d,obj,updated in targets:
        check(describe(name)['updateTime']==obj['updateTime'],'Concurrent update detected')
        print('Updating',name,flush=True)
        command('gcloud','functions','deploy',name,*flags,'--source',str(d/'candidate'),
                '--ignore-file',str(ignore),'--quiet','--format=value(state)')
        new = describe(name)
        check(stable(obj)==stable(new),'Configuration changed. Review before proceeding.')
        check(download(new,d/'deployed')==updated,'Deployed source differs from candidate')
        print(name,'verified',new['serviceConfig']['revision'],flush=True)
    print('WEEK_BACKENDS_VERIFIED',flush=True)


if __name__=='__main__':
    os.umask(0o077)
    project = sys.argv[1]
    flags = ['--gen2','--region',REGION,'--project',project]
    work = Path(tempfile.mkdtemp(prefix='dp-week-',dir=Path.home()))
    print('Private rollback directory',work.name,flush=True)
    try:
        run()
    except subprocess.CalledProcessError as exc:
        (work/'failure.log').write_text(exc.stderr or '')
        sys.exit('Stopped during '+ ' '.join(exc.cmd[:3]) + '. Details in private failure.log. Do not post secrets.')
    except Exception as exc:
        sys.exit('Stopped: '+(str(exc) if isinstance(exc,RuntimeError) else type(exc).__name__))
