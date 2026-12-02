#!/usr/bin/env python3
"""Exercise event patch against real catalog in disposable checkout."""
import json
import subprocess
import tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def run(*args):return subprocess.check_output(args,cwd=ROOT,text=True).strip()
assert not run('git','status','--porcelain')
data=json.loads((ROOT/'data/events.json').read_text(encoding='utf-8'))
old=data['occurrences'][0];event=data['events'][old['eventId']]
record={'event':event,'occurrence':{**old,'status':'cancelled','source':{**old['source'],'checked':'2026-12-02'}}}
patch={'schema':'prikhoperye-event-patch-v1','base':run('git','rev-parse','HEAD'),'previous':{'event':event,'occurrence':old},'record':record}
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'event.json';path.write_text(json.dumps(patch,ensure_ascii=False),encoding='utf-8')
    run('python3','scripts/import-event-patch.py',str(path));assert not run('git','status','--porcelain')
    run('python3','scripts/import-event-patch.py',str(path),'--write')
    actual=json.loads((ROOT/'data/events.json').read_text(encoding='utf-8'))
    assert actual['events']==data['events'] and actual['occurrences'][0]==record['occurrence'] and actual['occurrences'][1:]==data['occurrences'][1:]
    assert run('python3','scripts/import-event-patch.py',str(path))=='No changes.'
    run('node','scripts/build-place-cards.mjs')
    run('node','scripts/check-events.mjs')
    run('node','scripts/check-entity-core.mjs')
    run('python3','scripts/check-site.py')
    before=run('git','diff');run('node','scripts/build-place-cards.mjs');assert run('git','diff')==before
print('Event patch integration: OK')
