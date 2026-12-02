#!/usr/bin/env python3
"""Stage a static Pages archive from tracked public files, without editor server or preview."""
import argparse
import io
import subprocess
import tarfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
EXCLUDE={'editor-server','editor-preview','.github','scripts','docs'}
def git(*args):
    return subprocess.check_output(['git',*args],cwd=ROOT)
def stage(dest,revision):
    sha=git('rev-parse','--verify',revision+'^{commit}').decode().strip()
    if dest.exists():raise ValueError('Destination must be new')
    top=git('ls-tree','--name-only','-z',sha).decode().split('\0')
    files=[p for p in top if p and p not in EXCLUDE and (not p.startswith('.') or p=='.nojekyll')]
    raw=git('archive','--format=tar',sha,'--',*files)
    dest.mkdir()
    with tarfile.open(fileobj=io.BytesIO(raw)) as archive:
        for member in archive.getmembers():
            p=Path(member.name)
            if p.is_absolute() or '..' in p.parts or p.parts[0] in EXCLUDE or not (member.isfile() or member.isdir()):
                raise ValueError('Unsafe archive entry')
            if p.suffix.lower() in {'.php','.sqlite','.db','.py','.sh','.env'}:
                raise ValueError('Unexpected server or database file in public build: '+str(p))
        archive.extractall(dest,filter='data')
    for name in ('index.html','CNAME','.nojekyll','data/catalog.js','media-library/index.html','sitemap.xml'):
        if not (dest/name).is_file():raise ValueError('Public build incomplete: '+name)
    print('Staged public revision '+sha)
if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('destination',type=Path);a.add_argument('--revision',default='HEAD')
    args=a.parse_args();stage(args.destination,args.revision)
