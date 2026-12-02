#!/usr/bin/env python3
"""Validate a photo handoff and append a gallery image without overwriting existing covers.
Run on a clean release branch. Preview is default; --write writes data and two images.
No network, no ZIP extraction, no automatic Git commit or publication.
"""
import argparse
import copy
import hashlib
import io
import json
import re
import subprocess
import zipfile
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
LICENSES = {
    'cc-by-4': ('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/'),
    'cc-by-sa-4': ('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'),
    'cc-by-sa-3': ('CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/'),
    'cc-by-3': ('CC BY 3.0','https://creativecommons.org/licenses/by/3.0/'),
    'cc0': ('CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/'),
    'public-domain': ('Общественное достояние','https://creativecommons.org/publicdomain/mark/1.0/'),
}
MAX_FILE = 8 * 1024 * 1024
ID = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*')
HEX = re.compile(r'[a-f0-9]{64}')
SHA = re.compile(r'[a-f0-9]{40}')
ASSET = re.compile(r'editor-[a-f0-9]{32}')

def require(ok, message):
    if not ok:
        raise ValueError(message)

def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True).strip()

def catalog_from(raw):
    raw = raw.strip()
    require(raw.startswith('export default ') and raw.endswith(';'), 'Unknown catalog format')
    return json.loads(raw[len('export default '):-1])

def text(value, limit):
    return isinstance(value, str) and 0 < len(value.strip()) <= limit and value == value.strip() and not any(ord(c)<32 and c not in '\n\t' for c in value)

def https(value):
    if not isinstance(value, str) or not re.fullmatch(r'https://[^/\s@]+/[^\s<>\\]*',value,re.I):
        return False
    p = urlsplit(value)
    return p.scheme == 'https' and bool(p.hostname) and not p.username and not p.password

def check_image(raw, width, height):
    require(len(raw)<=MAX_FILE and len(raw)>=12 and raw[:4]==b'RIFF' and raw[8:12]==b'WEBP', 'Invalid WebP file')
    require(int.from_bytes(raw[4:8],'little')+8==len(raw),'WebP size mismatch')
    pos=12
    while pos<len(raw):
        require(pos+8<=len(raw),'Invalid WebP chunk')
        tag=raw[pos:pos+4]
        n=int.from_bytes(raw[pos+4:pos+8],'little')
        require(tag in {b'VP8 ',b'VP8L',b'VP8X',b'ALPH'},'Unexpected metadata or animation chunk')
        pos+=8+n+(n%2)
        require(pos<=len(raw),'Truncated WebP chunk')
    require(pos==len(raw),'Invalid WebP structure')
    with Image.open(io.BytesIO(raw)) as im:
        require(im.format=='WEBP' and im.size==(width,height) and getattr(im,'n_frames',1)==1,'WebP dimension mismatch')
        im.load()

def read_package(path):
    require(path.stat().st_size<=2*MAX_FILE+256*1024,'Package too large')
    with zipfile.ZipFile(path) as z:
        infos=z.infolist()
        require(len(infos)==3 and len({i.filename for i in infos})==3 and all(not i.is_dir() and not i.flag_bits&1 for i in infos),'Unexpected ZIP entries')
        require('photo-release.json' in z.namelist() and z.getinfo('photo-release.json').file_size<=128*1024,'Missing or large manifest')
        m=json.loads(z.read('photo-release.json'))
        keys={'schema','base','asset','title','caption','alt','author','year','rights','width','height','thumbWidth','thumbHeight','targets','files'}
        require(isinstance(m,dict) and set(m)==keys and m['schema']=='prikhoperye-photo-handoff-v1','Unsupported manifest')
        require(isinstance(m['base'],str) and SHA.fullmatch(m['base']) and isinstance(m['asset'],str) and ASSET.fullmatch(m['asset']),'Invalid revision or asset')
        for k,limit in [('title',1000),('caption',1000),('alt',2000),('author',1000),('year',100)]:
            require(text(m[k],limit),'Invalid public field: '+k)
        r=m['rights']
        require(isinstance(r,dict) and set(r)=={'mode','code','source'},'Invalid rights fields')
        if r['mode']=='author_permission':
            require(r['code']=='permission' and (r['source'] is None or https(r['source'])),'Invalid author permission')
        else:
            require(r['mode']=='licensed_copy' and isinstance(r['code'],str) and r['code'] in LICENSES and https(r['source']),'Invalid license')
        w,h,tw,th=(m[k] for k in ('width','height','thumbWidth','thumbHeight'))
        require(all(type(v) is int and v>0 for v in (w,h,tw,th)) and max(w,h)<=1600 and max(tw,th)<=520 and tw<=w and th<=h,'Invalid dimensions')
        require(abs(tw*h-th*w)<=max(w,h)*2,'Inconsistent thumbnail ratio')
        targets=m['targets']
        require(isinstance(targets,list) and 1<=len(targets)<=20,'Invalid target count')
        seen=set()
        for t in targets:
            require(isinstance(t,dict) and set(t)=={'place_id','preferred_cover','expected_cover'} and isinstance(t['place_id'],str) and ID.fullmatch(t['place_id']) and type(t['preferred_cover']) is bool and t['place_id'] not in seen,'Invalid target')
            seen.add(t['place_id'])
        names=['media/photos/'+m['asset']+'.webp','media/photos/'+m['asset']+'-thumb.webp']
        require(set(z.namelist())=={'photo-release.json',*names},'Unexpected path in archive')
        require(isinstance(m['files'],list) and len(m['files'])==2,'Invalid file list')
        files={}
        for f in m['files']:
            require(isinstance(f,dict) and set(f)=={'path','sha256'} and f['path'] in names and f['path'] not in files and isinstance(f['sha256'],str) and HEX.fullmatch(f['sha256']),'Invalid file metadata')
            name=f['path'];require(z.getinfo(name).file_size<=MAX_FILE,'Oversized derivative')
            raw=z.read(name)
            require(hashlib.sha256(raw).hexdigest()==f['sha256'],'Checksum mismatch')
            check_image(raw,*( (tw,th) if name==names[1] else (w,h) ))
            files[name]=raw
        return m,files

def prepare(catalog, base_catalog, manifest, allow_gallery_only=False):
    m=manifest
    places={p['id']:p for p in catalog['places']}
    original={p['id']:p for p in base_catalog['places']}
    require(len(places)==len(catalog['places']),'Duplicate place IDs')
    if any(t['preferred_cover'] for t in m['targets']):
        require(allow_gallery_only,'Cover replacement not supported yet; explicitly use --gallery-only to retain the current cover')
    r=m['rights']
    label,url=('С разрешения автора',None) if r['mode']=='author_permission' else LICENSES[r['code']]
    photo={'asset':m['asset'],'title':m['title'],'caption':m['caption'],'alt':m['alt'],'author':m['author'],'year':m['year'],
           'rightsMode':r['mode'],'license':label,'licenseUrl':url,'source':r['source'],
           'src':'/media/photos/'+m['asset']+'.webp','thumb':'/media/photos/'+m['asset']+'-thumb.webp',
           'width':m['width'],'height':m['height'],'thumbWidth':m['thumbWidth']}
    for t in m['targets']:
        k=t['place_id'];require(k in places and k in original,'Unknown place: '+k)
        p,old=places[k],original[k]
        require(p.get('cover')==old.get('cover')==t['expected_cover'],'Cover changed: '+k)
        require(all(p.get(f)==old.get(f) for f in ('name','locality','region','category','area')),'Place identity changed: '+k)
    result=copy.deepcopy(catalog)
    targets={t['place_id'] for t in m['targets']}
    for p in result['places']:
        matches=[c for c in ([p['cover']] if p.get('cover') else [])+p.get('gallery',[]) if c['asset']==m['asset']]
        if matches:
            require(p['id'] in targets and len(matches)==1 and matches[0]==photo and (not p.get('cover') or p['cover']['asset']!=m['asset']),'Existing asset conflict')
        elif p['id'] in targets:
            p.setdefault('gallery',[]).append(photo)
    return result

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('package',type=Path)
    parser.add_argument('--write',action='store_true')
    parser.add_argument('--gallery-only',action='store_true',help='Explicitly defer any requested cover changes')
    a=parser.parse_args()
    require(not git('status','--porcelain'),'Use a clean release checkout; commit or stash existing work first')
    m,files=read_package(a.package)
    subprocess.run(['git','merge-base','--is-ancestor',m['base'],'HEAD'],cwd=ROOT,check=True)
    base=catalog_from(git('show',m['base']+':data/catalog.js'))
    path=ROOT/'data/catalog.js';catalog=catalog_from(path.read_text(encoding='utf-8'))
    result=prepare(catalog,base,m,a.gallery_only)
    # Exercise the same registry as the public generator before touching files.
    subprocess.run(['node','--input-type=module','-e',"import {mediaRows} from './scripts/media-core.mjs';import{readFileSync}from'node:fs';mediaRows(JSON.parse(readFileSync(0,'utf8')),{videos:[]},()=>null);"],cwd=ROOT,input=json.dumps(result,ensure_ascii=False),text=True,check=True)
    for name,raw in files.items():
        dest=ROOT/name
        require(not dest.is_symlink() and dest.parent.resolve()==(ROOT/'media/photos').resolve(),'Unsafe output location')
        require(not dest.exists() or dest.read_bytes()==raw,'Existing image conflict: '+name)
    print('Gallery targets:', ', '.join(t['place_id'] for t in m['targets']))
    print('Cover requests deferred:',sum(t['preferred_cover'] for t in m['targets']))
    if a.write:
        for name,raw in files.items():
            dest=ROOT/name
            if not dest.exists():
                with dest.open('xb') as f:f.write(raw)
        if result!=catalog:
            path.write_text('export default '+json.dumps(result,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')+';\n',encoding='utf-8')
        print('Gallery inputs written. Run the existing generators and checks before committing.')
    else:
        print('Preview only; no files written.')

if __name__=='__main__':
    main()
