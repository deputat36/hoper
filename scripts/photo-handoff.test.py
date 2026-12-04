#!/usr/bin/env python3
import copy
import hashlib
import importlib.util
import io
import json
import tempfile
import zipfile
from pathlib import Path
from PIL import Image

spec=importlib.util.spec_from_file_location('handoff',Path(__file__).with_name('import-photo-handoff.py'))
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
def fails(fn):
    try:fn()
    except (ValueError,TypeError,KeyError):return
    raise AssertionError('Expected rejection')
def image(w,h):
    buf=io.BytesIO();Image.new('RGB',(w,h),(20,90,120)).save(buf,format='WEBP');return buf.getvalue()
asset='editor-'+'a'*32
files={'media/photos/'+asset+'.webp':image(1000,500),'media/photos/'+asset+'-thumb.webp':image(520,260)}
cover={'asset':'old-cover'}
catalog={'places':[{'id':'museum','name':'Музей','cover':cover},{'id':'park','name':'Парк'}],'routes':[]}
m={'schema':'prikhoperye-photo-handoff-v1','base':'a'*40,'asset':asset,'title':'Фото','caption':'Фото','alt':'Парк','author':'Автор','year':'2026','rights':{'mode':'author_permission','code':'permission','source':None},'width':1000,'height':500,'thumbWidth':520,'thumbHeight':260,'targets':[{'place_id':'museum','preferred_cover':True,'expected_cover':cover},{'place_id':'park','preferred_cover':False,'expected_cover':None}],'files':[{'path':k,'sha256':hashlib.sha256(v).hexdigest()} for k,v in files.items()]}
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'photo.zip'
    def pack(manifest,extra=False):
        with zipfile.ZipFile(path,'w') as z:
            z.writestr('photo-release.json',json.dumps(manifest))
            for k,v in files.items():z.writestr(k,v)
            if extra:z.writestr('../private.txt','private')
    pack(m);manifest,raw=module.read_package(path)
    assert raw==files
    fails(lambda:module.prepare(catalog,catalog,manifest))
    result=module.prepare(catalog,catalog,manifest,True)
    assert result['places'][0]['cover']==cover and result['places'][1].get('cover') is None
    assert result['places'][0]['gallery']==result['places'][1]['gallery']
    assert module.prepare(result,catalog,manifest,True)==result
    assert 'gallery' not in catalog['places'][0]
    changed=copy.deepcopy(catalog);changed['places'][0]['cover']={'asset':'changed'}
    fails(lambda:module.prepare(changed,catalog,manifest,True))
    pack(m,True);fails(lambda:module.read_package(path))
    bad=copy.deepcopy(m);bad['files'][0]['sha256']='b'*64
    pack(bad);fails(lambda:module.read_package(path))
    bad=copy.deepcopy(m);bad['rights']['evidence']='PRIVATE'
    pack(bad);fails(lambda:module.read_package(path))
    bad=copy.deepcopy(m);bad['thumbWidth']=519
    pack(bad);fails(lambda:module.read_package(path))
print('Photo handoff: OK')
