#!/usr/bin/env python3
"""Exercise provider importer and generated pages on a disposable checkout."""
import copy
import json
import subprocess
import tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def run(*args):
    return subprocess.check_output(args,cwd=ROOT,text=True).strip()
assert not run('git','status','--porcelain')
data=json.loads((ROOT/'data/providers.json').read_text(encoding='utf-8'))
old=data['services'][0]
record={**old,'name':'CI fixture service — not published'}
patch={'schema':'prikhoperye-provider-patch-v1','base':run('git','rev-parse','HEAD'),'kind':'services','previous':old,'record':record}
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'provider.json'
    path.write_text(json.dumps(patch,ensure_ascii=False),encoding='utf-8')
    run('python3','scripts/import-provider-patch.py',str(path))
    assert not run('git','status','--porcelain')
    run('python3','scripts/import-provider-patch.py',str(path),'--write')
    actual=json.loads((ROOT/'data/providers.json').read_text(encoding='utf-8'))
    assert actual['organizations']==data['organizations']
    assert actual['services'][0]==record and actual['services'][1:]==data['services'][1:]
    assert run('python3','scripts/import-provider-patch.py',str(path))=='No changes.'
    run('node','scripts/build-place-cards.mjs')
    run('node','scripts/check-providers.mjs')
    run('node','scripts/check-entity-core.mjs')
    run('python3','scripts/check-site.py')
    assert record['name'] in (ROOT/'uslugi/index.html').read_text(encoding='utf-8')
    before=run('git','diff')
    run('node','scripts/build-place-cards.mjs')
    assert run('git','diff')==before
print('Provider patch integration: OK')
