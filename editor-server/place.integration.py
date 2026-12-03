#!/usr/bin/env python3
"""Exercise the existing site importer with PHP-generated fixtures in a disposable checkout."""
import json
import subprocess
import tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def run(*args):
    return subprocess.check_output(args,cwd=ROOT,text=True)
assert not run('git','status','--porcelain').strip()
sha=run('git','rev-parse','HEAD').strip()
patch=json.loads(run('php','editor-server/place-fixture.test.php',sha))
search_index=ROOT/'data/search-index.js'
search_before=search_index.read_bytes()
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'place.json';path.write_text(json.dumps(patch,ensure_ascii=False),encoding='utf-8')
    preview=run('python3','scripts/apply-release.py',str(path))
    assert not run('git','status','--porcelain').strip(),'Preview wrote files'
    print(preview)
    print(run('python3','scripts/apply-release.py',str(path),'--write'))
    pid=patch['create'][0]['id'];page=ROOT/'mesta'/pid/'index.html'
    assert page.exists() and 'CI fixture place' in page.read_text(encoding='utf-8')
    search_after=search_index.read_text(encoding='utf-8')
    assert search_after.encode()!=search_before,'Editor import did not regenerate search'
    assert f'/mesta/{pid}/' in search_after,'Published place missing from search'
    print(run('node','scripts/check-search-cache.mjs'))
    visits=json.loads((ROOT/'data/place-visits.json').read_text(encoding='utf-8'))
    assert visits['places']['bsk-museum']['facts']['hours']['text']=='CI fixture only — not published'
    assert 'Preview: 0 file(s).' in run('python3','scripts/apply-release.py',str(path))
    print(run('node','scripts/check-catalog.mjs'))
    print(run('python3','scripts/check-site.py'))
print('Place editor and existing importer: OK')
