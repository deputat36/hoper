#!/usr/bin/env python3
"""Test video import and public regeneration in a disposable checkout only."""
import json
import subprocess
import tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def run(*args):return subprocess.check_output(args,cwd=ROOT,text=True).strip()
assert not run('git','status','--porcelain')
data=json.loads(run('node','--input-type=module','-e',"import data from './data/videos.js';console.log(JSON.stringify(data))"))
old=next(v for v in data['videos'] if v['published'] and v['externalOnly'] and v['placeIds'])
record={**old,'description':old['description']+' CI fixture only.'}
patch={'schema':'prikhoperye-video-patch-v1','base':run('git','rev-parse','HEAD'),'kind':'videos','id':old['id'],'previous':old,'record':record}
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'video.json';path.write_text(json.dumps(patch,ensure_ascii=False),encoding='utf-8')
    run('node','scripts/import-video-patch.mjs',str(path));assert not run('git','status','--porcelain')
    run('node','scripts/import-video-patch.mjs',str(path),'--write')
    actual=json.loads(run('node','--input-type=module','-e',"import data from './data/videos.js';console.log(JSON.stringify(data))"))
    expected={**data,'videos':[record if v['id']==old['id'] else v for v in data['videos']]}
    assert actual==expected
    assert run('node','scripts/import-video-patch.mjs',str(path))=='No changes.'
    run('node','scripts/build-place-cards.mjs')
    run('node','scripts/check-vk-videos.mjs')
    run('node','scripts/check-entity-core.mjs')
    run('python3','scripts/check-site.py')
    assert 'CI fixture only.' in (ROOT/'mesta'/old['placeIds'][0]/'index.html').read_text(encoding='utf-8')
    before=run('git','diff');run('node','scripts/build-place-cards.mjs');assert run('git','diff')==before
print('Video patch integration: OK')
