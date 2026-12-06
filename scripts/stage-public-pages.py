#!/usr/bin/env python3
"""Stage a committed static site; fail closed on unexpected public paths."""
import argparse
import io
import subprocess
import tarfile
import tempfile
import shutil
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]
EXCLUDE={'editor-server','editor-preview','.github','scripts','docs','tools'}
EXCLUDED_FILES={'README.md','LICENSE','LICENSE.md','CONTRIBUTING.md','CHANGELOG.md','package.json','package-lock.json','pyproject.toml','requirements.txt'}
ROOT_NAMES={'CNAME','.nojekyll','robots.txt','sitemap.xml','manifest.json'}
ASSET_DIRS={'data','media','assets','fonts','icons','images','img','vendor','css','js','travel-backup','poisk','sravnenie'}
STATIC_SUFFIXES={'.html','.js','.mjs','.css','.json','.geojson','.csv','.xml','.txt','.svg','.png','.jpg','.jpeg','.webp','.gif','.avif','.ico','.woff','.woff2','.ttf','.otf','.webmanifest','.pdf','.gpx','.kml'}
REQUIRED={'index.html','CNAME','.nojekyll','data/catalog.js','media-library/index.html','sitemap.xml','robots.txt'}

def git(root,*args):
    return subprocess.check_output(['git',*args],cwd=root)

def inventory(root,sha):
    sitemap=ET.fromstring(git(root,'show',sha+':sitemap.xml'))
    public_dirs=set(ASSET_DIRS)
    host=git(root,'show',sha+':CNAME').decode().strip()
    for loc in sitemap.findall('.//{*}loc'):
        u=urlsplit(loc.text or '')
        if u.scheme!='https' or u.netloc!=host or not u.path.startswith('/') or u.query or u.fragment:
            raise ValueError('Invalid sitemap URL: '+str(loc.text))
        parts=PurePosixPath(u.path.lstrip('/')).parts
        if len(parts)>1 or (parts and u.path.endswith('/')):public_dirs.add(parts[0])
    selected=set()
    for entry in git(root,'ls-tree','-r','-z',sha).decode('utf-8').split('\0'):
        if not entry:continue
        meta,name=entry.split('\t',1);mode,kind,_=meta.split(' ')
        p=PurePosixPath(name)
        if p.is_absolute() or '..' in p.parts or '\\' in name:raise ValueError('Unsafe tracked path: '+name)
        top=p.parts[0]
        if top in EXCLUDE or (len(p.parts)==1 and (name in EXCLUDED_FILES or (name.startswith('.') and name!='.nojekyll'))):continue
        if kind!='blob' or mode not in ('100644','100755'):raise ValueError('Non-regular public entry: '+name)
        if any(part.startswith('.') for part in p.parts) and name!='.nojekyll':raise ValueError('Hidden public path: '+name)
        if len(p.parts)>1 and top not in public_dirs:raise ValueError('Unreviewed public directory: '+name)
        if name not in ROOT_NAMES and p.suffix.lower() not in STATIC_SUFFIXES:raise ValueError('Unreviewed public file type: '+name)
        if len(p.parts)==1 and p.suffix.lower() in {'.json','.csv','.txt','.xml','.pdf','.gpx','.kml'} and name not in ROOT_NAMES:
            raise ValueError('Unreviewed root data file: '+name)
        selected.add(name)
    if not REQUIRED<=selected:raise ValueError('Public build incomplete: '+', '.join(sorted(REQUIRED-selected)))
    # Optional migration feature: an incomplete public backup UI must never ship.
    backup={'travel-backup/index.html','travel-backup.js','travel-backup-page.js','travel-backup.css'}
    home=git(root,'show',sha+':index.html').decode('utf-8')
    if selected & backup or '/travel-backup/' in home:
        if not backup<=selected:raise ValueError('Travel backup incomplete: '+', '.join(sorted(backup-selected)))
    return selected

def stage(dest,revision,root=ROOT):
    dest=Path(dest).resolve();root=Path(root).resolve()
    if dest.exists() or dest==root or root in dest.parents:raise ValueError('Destination must be new and outside repository')
    sha=git(root,'rev-parse','--verify',revision+'^{commit}').decode().strip()
    selected=inventory(root,sha)
    # Archive only reviewed roots; then verify every archived member against exact inventory.
    tops=sorted({PurePosixPath(p).parts[0] for p in selected})
    raw=git(root,'archive','--format=tar',sha,'--',*tops)
    dest.parent.mkdir(parents=True,exist_ok=True)
    tmp=Path(tempfile.mkdtemp(prefix='.public-stage-',dir=dest.parent))
    try:
        with tarfile.open(fileobj=io.BytesIO(raw)) as archive:
            seen=set();directories={str(parent) for name in selected for parent in PurePosixPath(name).parents if str(parent)!='.'}
            for m in archive.getmembers():
                name=m.name.rstrip('/')
                if m.isdir() and name in directories:continue
                if not m.isfile() or name not in selected or name in seen:raise ValueError('Unexpected archive entry: '+name)
                seen.add(name)
            if seen!=selected:raise ValueError('Archive differs from tracked inventory')
            archive.extractall(tmp,filter='data')
        if dest.exists():raise ValueError('Destination already exists')
        tmp.rename(dest)
    finally:
        if tmp.exists():shutil.rmtree(tmp)
    print(f'Staged public revision {sha}: {len(selected)} files')
if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('destination',type=Path);a.add_argument('--revision',default='HEAD')
    args=a.parse_args();stage(args.destination,args.revision)
