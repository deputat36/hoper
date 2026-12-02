#!/usr/bin/env python3
"""Offline backup and restore for the private editor data. Stop PHP and release workers first."""
import argparse
import hashlib
import json
import os
import re
import shutil
import sqlite3
import tempfile
from pathlib import Path

DIRS=('photos','derivatives','release-queue')
FILES=('editor.sqlite','catalog.json')
HEX=re.compile(r'[a-f0-9]{64}')
NAME=re.compile(r'[a-f0-9]{32}(?:-[a-f0-9]{32}(?:-thumb)?\.webp|\.zip)?')
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def private_path(p):
    p=p.absolute()
    require(not p.is_symlink(),'Symlink not allowed')
    p=p.resolve()
    require(not any((a/'.git').exists() for a in (p,*p.parents)),'Private data must not be in Git')
    return p
def sha(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()
def sqlite_check(path):
    require(path.is_file() and not path.is_symlink(),'Missing database')
    db=sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)
    try:
        require(db.execute('PRAGMA integrity_check').fetchall()==[('ok',)],'Database integrity check failed')
        require(not db.execute('PRAGMA foreign_key_check').fetchall(),'Database foreign-key check failed')
        tables={r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        require({'photos','photo_derivatives','release_jobs'}<=tables,'Unsupported or incomplete schema')
        return db
    except Exception:db.close();raise
def check_references(root):
    db=sqlite_check(root/'editor.sqlite')
    try:
        for pid,h in db.execute('SELECT id,sha256 FROM photos'):
            require(re.fullmatch('[a-f0-9]{32}',pid) and HEX.fullmatch(h),'Invalid photo record')
            p=root/'photos'/pid;require(p.is_file() and not p.is_symlink() and sha(p)==h,'Original missing or corrupted')
        for pid,g in db.execute('SELECT photo_id,generation FROM photo_derivatives'):
            require(all(re.fullmatch('[a-f0-9]{32}',v) for v in (pid,g)),'Invalid derivative record')
            for suffix in ('.webp','-thumb.webp'):
                p=root/'derivatives'/(pid+'-'+g+suffix)
                require(p.is_file() and not p.is_symlink(),'Derivative missing')
        for job,h in db.execute('SELECT id,package_sha FROM release_jobs'):
            require(re.fullmatch('[a-f0-9]{32}',job) and HEX.fullmatch(h),'Invalid release record')
            p=root/'release-queue'/(job+'.zip')
            require(p.is_file() and not p.is_symlink() and sha(p)==h,'Release package missing or corrupted')
    finally:db.close()
def inventory(root):
    paths=[]
    for f in FILES:
        p=root/f
        if p.exists():
            require(p.is_file() and not p.is_symlink(),'Invalid data file')
            paths.append(p)
    for d in DIRS:
        folder=root/d
        if not folder.exists():continue
        require(folder.is_dir() and not folder.is_symlink(),'Invalid data directory')
        for p in folder.iterdir():
            require(p.is_file() and not p.is_symlink() and NAME.fullmatch(p.name),'Unexpected private storage entry')
            paths.append(p)
    return {str(p.relative_to(root)):sha(p) for p in sorted(paths)}
def copy_verified(src,dst,entries):
    for name,digest in entries.items():
        relative=Path(name)
        require(not relative.is_absolute() and '..' not in relative.parts,'Invalid manifest path')
        require(name in FILES or len(relative.parts)==2 and relative.parts[0] in DIRS and NAME.fullmatch(relative.name),'Unexpected manifest path')
        p=src/relative;q=dst/relative
        require(p.is_file() and not p.is_symlink() and not p.parent.is_symlink(),'Missing or unsafe source')
        q.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        shutil.copyfile(p,q);q.chmod(0o600)
        require(sha(q)==digest,'Backup checksum mismatch')
def new_target(src,dst):
    src=private_path(src);dst=private_path(dst)
    require(src.is_dir() and not dst.exists() and dst.parent.is_dir(),'Source must exist and destination must be new')
    require(src!=dst and src not in dst.parents and dst not in src.parents,'Source and destination must be separate')
    return src,dst
def backup(src,dst):
    src,dst=new_target(src,dst)
    require(not any((src/('editor.sqlite'+s)).exists() for s in ('-wal','-shm','-journal')),'Database sidecar exists; stop all services and checkpoint first')
    check_references(src)
    entries=inventory(src)
    stage=Path(tempfile.mkdtemp(prefix='.editor-backup-',dir=dst.parent))
    try:
        copy_verified(src,stage,entries)
        require(inventory(src)==entries,'Data changed during backup; stop all writers')
        check_references(stage)
        manifest={'schema':'prikhoperye-backup-v1','files':entries}
        (stage/'backup-manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
        (stage/'backup-manifest.json').chmod(0o600)
        require(not dst.exists(),'Destination already exists')
        stage.rename(dst)
    finally:
        if stage.exists():shutil.rmtree(stage)
def restore(src,dst):
    src,dst=new_target(src,dst)
    manifest_path=src/'backup-manifest.json'
    require(manifest_path.is_file() and not manifest_path.is_symlink(),'Missing backup manifest')
    m=json.loads(manifest_path.read_text(encoding='utf-8'))
    require(m.get('schema')=='prikhoperye-backup-v1' and isinstance(m.get('files'),dict),'Invalid backup manifest')
    require(all(isinstance(v,str) and HEX.fullmatch(v) for v in m['files'].values()),'Invalid checksums')
    require(inventory(src)==m['files'],'Backup inventory mismatch')
    stage=Path(tempfile.mkdtemp(prefix='.editor-restore-',dir=dst.parent))
    try:
        copy_verified(src,stage,m['files'])
        for d in (*DIRS,'sessions'):(stage/d).mkdir(mode=0o700,exist_ok=True)
        check_references(stage)
        # Never restore active sessions. In-flight releases remain locked until operator reconciliation.
        require(not dst.exists(),'Destination already exists')
        stage.rename(dst)
    finally:
        if stage.exists():shutil.rmtree(stage)
if __name__=='__main__':
    os.umask(0o077)
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('action',choices=['backup','restore']);a.add_argument('source',type=Path);a.add_argument('destination',type=Path)
    a.add_argument('--offline-confirm',action='store_true',required=True,help='All PHP and release workers are stopped; destination is private')
    args=a.parse_args()
    (backup if args.action=='backup' else restore)(args.source,args.destination)
    print('Verified '+args.action+' completed.')
