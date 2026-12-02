#!/usr/bin/env python3
"""Integration test: import into a disposable CI checkout, never publish fixtures."""
import hashlib
import io
import json
import subprocess
import tempfile
import zipfile
from pathlib import Path
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
def run(*args):
    subprocess.run(args,cwd=ROOT,check=True)
def output(*args):
    return subprocess.check_output(args,cwd=ROOT,text=True).strip()
def image(w,h):
    buf=io.BytesIO()
    Image.new('RGB',(w,h),(37,80,100)).save(buf,format='WEBP')
    return buf.getvalue()
def catalog():
    return json.loads((ROOT/'data/catalog.js').read_text(encoding='utf-8').strip()[len('export default '):-1])
assert not output('git','status','--porcelain'),'Integration test requires a clean disposable checkout'
original=catalog()
covered=next(p for p in original['places'] if p.get('cover'))
uncovered=next(p for p in original['places'] if not p.get('cover'))
asset='editor-'+'e'*32
files={'media/photos/'+asset+'.webp':image(1000,500),'media/photos/'+asset+'-thumb.webp':image(520,260)}
manifest={'schema':'prikhoperye-photo-handoff-v1','base':output('git','rev-parse','HEAD'),'asset':asset,'title':'CI fixture only','caption':'CI fixture only','alt':'CI fixture only','author':'CI fixture only','year':'2026','rights':{'mode':'author_permission','code':'permission','source':None},'width':1000,'height':500,'thumbWidth':520,'thumbHeight':260,'targets':[{'place_id':p['id'],'preferred_cover':False,'expected_cover':p.get('cover')} for p in (covered,uncovered)],'files':[{'path':k,'sha256':hashlib.sha256(v).hexdigest()} for k,v in files.items()]}
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'photo.zip'
    with zipfile.ZipFile(path,'w') as z:
        z.writestr('photo-release.json',json.dumps(manifest))
        for name,data in files.items():z.writestr(name,data)
    run('python','scripts/import-photo-handoff.py',str(path))
    assert not output('git','status','--porcelain'),'Preview changed files'
    run('python','scripts/import-photo-handoff.py',str(path),'--write')
    run('node','scripts/build-place-cards.mjs')
    run('node','scripts/check-catalog.mjs')
    run('python','scripts/check-site.py')
    after={p['id']:p for p in catalog()['places']}
    for p in (covered,uncovered):
        actual=after[p['id']]
        assert actual.get('cover')==p.get('cover'),'Cover changed'
        assert any(photo['asset']==asset for photo in actual['gallery'])
        page=(ROOT/p['path'].lstrip('/')/'index.html').read_text(encoding='utf-8')
        assert asset in page and 'id="place-photo-gallery-h"' in page and 'С разрешения автора' in page
    assert asset in (ROOT/'media-library/index.html').read_text(encoding='utf-8')
    before=output('git','diff')
    run('node','scripts/build-place-cards.mjs')
    assert output('git','diff')==before,'Generation is not reproducible'
print('Photo handoff integration: OK')
