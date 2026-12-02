#!/usr/bin/env python3
"""Build a clean server-only install ZIP from a committed revision; no private data."""
import argparse
import hashlib
import json
import subprocess
import zipfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
FILES=('lib.php','storage.php','media.php','catalog.php','links.php','handoff.php','release.php','media-view.php',
       'place-editor.php','place-view.php','provider-editor.php','provider-view.php','plan-editor.php','plan-view.php','heritage-editor.php','heritage-view.php','video-editor.php','video-view.php','comparison-editor.php','comparison-view.php','assistant.php','assistant-view.php','quality.php','quality-view.php','quality-profiles.json','catalog-sync.php','server-health.php','server-health-view.php','workspace.php','workspace-view.php','tasks.php','tasks-view.php','partners.php','partners-view.php','accounts.php','intake-view.php','staff.php','staff-view.php','assignments.php','publication.php','publication-view.php','setup.php','verify-install.php','first-install.php','service.php','service-mode.php','preflight.php','maintenance.py','release-worker.py','public/index.php',
       'public/style.css','public/catalog.js','public/plan.js','public/intake.js')
def git(*args):
    return subprocess.check_output(['git',*args],cwd=ROOT)
def build(output,revision='HEAD'):
    sha=git('rev-parse','--verify',revision+'^{commit}').decode().strip()
    if output.exists():raise ValueError('Refusing to overwrite an existing archive')
    entries={p:git('show',sha+':editor-server/'+p) for p in FILES}
    manifest={'schema':'prikhoperye-editor-install-v1','revision':sha,'files':{p:hashlib.sha256(b).hexdigest() for p,b in entries.items()}}
    with zipfile.ZipFile(output,'x',compression=zipfile.ZIP_DEFLATED) as z:
        for name,data in entries.items():z.writestr('editor-server/'+name,data)
        z.writestr('editor-server/install-manifest.json',json.dumps(manifest,indent=2))
    return manifest
if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('output',type=Path);a.add_argument('--revision',default='HEAD')
    args=a.parse_args();print(json.dumps(build(args.output,args.revision),indent=2))
