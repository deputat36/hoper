#!/usr/bin/env python3
"""Historical registry integration test, only in a disposable CI checkout."""
import json
import subprocess
import tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def run(*args):return subprocess.check_output(args,cwd=ROOT,text=True).strip()
assert not run('git','status','--porcelain')
data=json.loads((ROOT/'data/articles.json').read_text(encoding='utf-8'))
old=data['articles'][0]
record={**old,'summary':old['summary']+' CI fixture only.'}
patch={'schema':'prikhoperye-heritage-patch-v1','base':run('git','rev-parse','HEAD'),'kind':'articles','previous':old,'record':record}
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'heritage.json';path.write_text(json.dumps(patch,ensure_ascii=False),encoding='utf-8')
    run('python3','scripts/import-heritage-patch.py',str(path));assert not run('git','status','--porcelain')
    run('python3','scripts/import-heritage-patch.py',str(path),'--write')
    actual=json.loads((ROOT/'data/articles.json').read_text(encoding='utf-8'))
    assert actual['articles'][0]==record and actual['articles'][1:]==data['articles'][1:]
    assert run('python3','scripts/import-heritage-patch.py',str(path))=='No changes.'
    run('node','scripts/build-place-cards.mjs')
    for check in ('check-history.mjs','check-timeline.mjs','check-articles.mjs','check-entity-core.mjs'):
        run('node','scripts/'+check)
    run('python3','scripts/check-site.py')
    assert 'CI fixture only.' in (ROOT/'stati'/record['id'][8:]/'index.html').read_text(encoding='utf-8')
    before=run('git','diff');run('node','scripts/build-place-cards.mjs');assert run('git','diff')==before
print('Heritage patch integration: OK')
