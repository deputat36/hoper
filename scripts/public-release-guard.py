#!/usr/bin/env python3
"""Read-only checks for a prepared Pages release. Does not publish or edit settings."""
import argparse, hashlib, json, re, subprocess
from pathlib import Path
from urllib.parse import urlsplit
ALLOWED={'prikhoperye.tosborisoglebsk.ru','xn--e1aahydcee5b9d.xn--p1ai'}
SHA=re.compile(r'[a-f0-9]{40}\Z')
def require(ok,message):
    if not ok:raise ValueError(message)
def verify_revision(mode,revision,current_main,expected_host,confirmation):
    require(mode in ('preview','publish','rollback'),'Invalid operation')
    require(SHA.fullmatch(revision) and SHA.fullmatch(current_main),'Full commit SHA required')
    require(expected_host in ALLOWED,'Unknown public host')
    if mode=='publish':
        require(revision==current_main,'Main changed: rebuild and reapprove')
        require(confirmation=='PUBLISH '+revision,'Explicit confirmation required')
    elif mode=='rollback':
        require(revision!=current_main,'Rollback must specify a previous revision')
        require(confirmation=='ROLLBACK '+revision,'Explicit rollback confirmation required')
    else:
        require(not confirmation,'Preview cannot carry deployment confirmation')
def verify_settings(settings,host):
    require(host in ALLOWED,'Unknown public host')
    require(settings.get('build_type')=='workflow','Pages source must be GitHub Actions')
    require(settings.get('cname')==host,'Pages Custom domain differs from artifact CNAME')
    u=urlsplit(settings.get('html_url') or '')
    require(u.scheme=='https' and u.netloc==host and u.path in ('','/') and not u.query and not u.fragment,'Unexpected Pages URL')
def file_inventory(root):
    root=Path(root)
    files={}
    for p in sorted(root.rglob('*')):
        require(not p.is_symlink(),'Unexpected symbolic link')
        if p.is_file():files[p.relative_to(root).as_posix()]=hashlib.sha256(p.read_bytes()).hexdigest()
    require(files,'Empty artifact')
    return files
def record(site,report,revision,host):
    require(SHA.fullmatch(revision),'Full commit SHA required')
    require(host in ALLOWED and (site/'CNAME').read_text().strip()==host,'Unexpected artifact CNAME')
    data={'schema':'prikhoperye-public-release-v1','revision':revision,'host':host,'files':file_inventory(site)}
    with report.open('x',encoding='utf-8') as f:json.dump(data,f,ensure_ascii=False,indent=2,sort_keys=True)
def verify_record(site,report,revision,host):
    data=json.loads(report.read_text(encoding='utf-8'))
    require(data.get('schema')=='prikhoperye-public-release-v1' and data.get('revision')==revision and data.get('host')==host,'Artifact identity mismatch')
    require((site/'CNAME').read_text().strip()==host,'Artifact CNAME changed')
    require(file_inventory(site)==data.get('files'),'Artifact files changed')
def manifest_digest(report):
    return hashlib.sha256(report.read_bytes()).hexdigest()
def verify_approval(mode,report,expected):
    require(mode in ('preview','publish','rollback'),'Invalid operation')
    digest=manifest_digest(report)
    if mode=='preview':
        require(not expected,'Preview must not contain a release digest')
    else:
        require(re.fullmatch(r'[a-f0-9]{64}',expected),'Approved preview SHA-256 required')
        require(digest==expected,'Prepared artifact differs from approved preview')
    return digest
def prepare_receipt(mode,site,report,revision,host,expected):
    require(mode in ('publish','rollback'),'Receipt requires publication or rollback')
    digest=verify_approval(mode,report,expected)
    verify_record(site,report,revision,host)
    receipt={'revision':revision,'host':host,'manifest_sha256':digest}
    with (site/'release-revision.json').open('x',encoding='utf-8') as file:
        json.dump(receipt,file,sort_keys=True)
        file.write('\n')

def main():
    a=argparse.ArgumentParser(description=__doc__);sub=a.add_subparsers(dest='command',required=True)
    v=sub.add_parser('revision');v.add_argument('mode');v.add_argument('revision');v.add_argument('main');v.add_argument('host');v.add_argument('confirmation')
    s=sub.add_parser('settings');s.add_argument('settings',type=Path);s.add_argument('host')
    for command in ('record','verify'):
        p=sub.add_parser(command);p.add_argument('site',type=Path);p.add_argument('report',type=Path);p.add_argument('revision');p.add_argument('host')
    d=sub.add_parser('approval');d.add_argument('mode');d.add_argument('report',type=Path);d.add_argument('expected')
    receipt=sub.add_parser('receipt')
    receipt.add_argument('mode');receipt.add_argument('site',type=Path);receipt.add_argument('report',type=Path)
    receipt.add_argument('revision');receipt.add_argument('host');receipt.add_argument('expected')
    x=a.parse_args()
    if x.command=='revision':
        verify_revision(x.mode,x.revision,x.main,x.host,x.confirmation)
        # Exact revision must exist on main history, not an arbitrary feature branch.
        subprocess.run(['git','merge-base','--is-ancestor',x.revision,x.main],check=True)
    elif x.command=='settings':verify_settings(json.loads(x.settings.read_text(encoding='utf-8')),x.host)
    elif x.command=='record':record(x.site,x.report,x.revision,x.host)
    elif x.command=='approval':
        print(verify_approval(x.mode,x.report,x.expected));return
    elif x.command=='receipt':prepare_receipt(x.mode,x.site,x.report,x.revision,x.host,x.expected)
    else:verify_record(x.site,x.report,x.revision,x.host)
    print('Release guard: OK ('+x.command+')')
if __name__=='__main__':main()
