#!/usr/bin/env python3
"""Build a public-only bootstrap archive from a trusted committed catalog revision."""
import argparse, hashlib, json, subprocess, zipfile
from pathlib import Path
FILES=('catalog.js','place-visits.json','providers.json','events.json','historical-people.json','historical-timeline.json','articles.json','entity-registry.js','videos.js')
ROOT=Path(__file__).resolve().parents[1]
def main():
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('output',type=Path);a.add_argument('--revision',default='HEAD');a.add_argument('--repo',type=Path,default=ROOT);args=a.parse_args()
    def git(*v):return subprocess.check_output(['git',*v],cwd=args.repo)
    sha=git('rev-parse','--verify',args.revision+'^{commit}').decode().strip()
    entries={f:git('show',sha+':data/'+f) for f in FILES}
    manifest={'schema':'prikhoperye-catalog-bootstrap-v1','sha':sha,'files':{f:hashlib.sha256(raw).hexdigest() for f,raw in entries.items()}}
    with zipfile.ZipFile(args.output,'x',compression=zipfile.ZIP_DEFLATED) as z:
        for f,raw in entries.items():z.writestr(f,raw)
        z.writestr('manifest.json',json.dumps(manifest,indent=2))
    print(json.dumps({'sha':sha,'files':len(entries)}))
if __name__=='__main__':main()
