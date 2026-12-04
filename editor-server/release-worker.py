#!/usr/bin/env python3
"""Trusted CLI release worker. Run outside the web process with a dedicated GitHub credential.
Never merges a PR. No secrets or private source data are included in Git.
"""
import argparse
import datetime
import hashlib
import json
import os
import re
import sqlite3
import subprocess
import tempfile
from pathlib import Path
from urllib.request import build_opener, HTTPRedirectHandler

REPO='deputat36/hoper'
REMOTE='https://github.com/'+REPO+'.git'
SITE='https://prikhoperye.tosborisoglebsk.ru'
NEW_SITE='https://xn--e1aahydcee5b9d.xn--p1ai'
ALLOWED_SITES=(SITE,NEW_SITE)
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        return None

def read_exact_https(url,limit):
    # No redirect is followed, even if it eventually returns to the original URL.
    with build_opener(NoRedirect()).open(url,timeout=20) as res:
        require(res.status==200 and res.geturl()==url,'Unexpected HTTP response')
        data=res.read(limit+1)
        require(len(data)<=limit,'Response exceeds limit')
        return data
SAFE_ENV={k:v for k,v in os.environ.items() if k in ('PATH','HOME','LANG','LC_ALL','TMPDIR','SYSTEMROOT','SSL_CERT_FILE','SSL_CERT_DIR')}
SAFE_ENV.update({'GIT_TERMINAL_PROMPT':'0','PYTHONDONTWRITEBYTECODE':'1'})
# Git credentials are configured only for the CLI worker account.
GIT_ENV={**os.environ,'GIT_TERMINAL_PROMPT':'0','GH_PROMPT_DISABLED':'1'}
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def cmd(args,cwd=None,auth=False):
    r=subprocess.run(args,cwd=cwd,env=GIT_ENV if auth else SAFE_ENV,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=180,check=False)
    if r.returncode:raise RuntimeError('Failed: '+args[0]+' '+args[1]+' (exit '+str(r.returncode)+')')
    return r.stdout.strip()
def transition(db,job,old,new,**values):
    allowed={'checked_sha','tree_sha','summary','pr_number'}
    require(set(values)<=allowed,'Invalid fields')
    with db:
        fields={'status':new,'updated_at':now(),**values}
        cur=db.execute('UPDATE release_jobs SET '+','.join(k+'=?' for k in fields)+' WHERE id=? AND status=?',(*fields.values(),job,old))
        require(cur.rowcount==1,'Concurrent state change')
        db.execute('INSERT INTO release_audit(job_id,created_at,status,actor) VALUES(?,?,?,?)',(job,now(),new,'worker'))
def claim(db,submit=False):
    with db:
        db.execute('BEGIN IMMEDIATE')
        row=db.execute("SELECT * FROM release_jobs WHERE status IN ("+("'queued','approved'" if submit else "'queued'")+") ORDER BY CASE status WHEN 'approved' THEN 0 ELSE 1 END,created_at,id LIMIT 1").fetchone()
        if not row:return None
        new='checking' if row['status']=='queued' else 'submitting'
        db.execute('UPDATE release_jobs SET status=?,updated_at=? WHERE id=?',(new,now(),row['id']))
        db.execute('INSERT INTO release_audit(job_id,created_at,status,actor) VALUES(?,?,?,?)',(row['id'],now(),new,'worker'))
        return dict(row)
def package_path(root,row):
    require(re.fullmatch('[a-f0-9]{32}',row['id']) is not None,'Invalid job ID')
    p=root/'release-queue'/(row['id']+'.zip')
    require(p.is_file() and not p.is_symlink() and p.stat().st_size<=17*1024*1024,'Invalid package')
    require(hashlib.sha256(p.read_bytes()).hexdigest()==row['package_sha'],'Package changed')
    return p
def verify_source(db,row):
    q=db.execute("""SELECT i.version AS iv,i.state,i.rights,m.version AS mv,l.version AS lv,d.generation
    FROM inbox i JOIN photos p ON p.inbox_id=i.id JOIN photo_editorial m ON m.photo_id=p.id
    JOIN photo_links_revision l ON l.photo_id=p.id JOIN photo_derivatives d ON d.photo_id=p.id
    WHERE p.id=? AND i.id=?""",(row['photo_id'],row['inbox_id'])).fetchone()
    require(q and tuple(q)==(row['inbox_version'],'accepted','confirmed',row['metadata_version'],row['links_version'],row['generation']),'Approved material changed')
SEARCH_VERSION_FILES={'poisk/index.html','search-portal-page.js'}
COMPACT_CATALOG='data/catalog-compact.js'

def verify_search_outputs(work,paths):
    changed=SEARCH_VERSION_FILES.intersection(paths)
    if not changed and 'data/search-index.js' not in paths:
        return
    require(changed==SEARCH_VERSION_FILES and 'data/search-index.js' in paths,
            'Incomplete generated search update')
    # Reuse the public generator on the baseline files and the staged index.
    # A content edit in either versioned file is not part of a photo release.
    cmd(['node','--input-type=module','-e',"""
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {versionSearchAssets} from './scripts/search-cache.mjs';
const read = ref => execFileSync('git', ['show', ref], {encoding:'utf8'});
const expected = versionSearchAssets(read(':data/search-index.js'),
    read('HEAD:search-portal-page.js'), read('HEAD:poisk/index.html'));
assert.equal(read(':search-portal-page.js'), expected.module);
assert.equal(read(':poisk/index.html'), expected.html);
"""],work)

def validate_paths(paths,asset):
    fixed={'data/catalog.js',COMPACT_CATALOG,'media/photos/'+asset+'.webp','media/photos/'+asset+'-thumb.webp'} | SEARCH_VERSION_FILES
    require(all(p in fixed or re.fullmatch(r'mesta/[a-z0-9-]+/index.html',p) or p in {'media-library/index.html','data/search-index.js','data/public-search.js','data/portal-search.js','data/entity-registry.js','data/place-insights-context.js','pomoch/index.html','data/public-search-index.js'} for p in paths),'Unexpected generated path; manual review required')
def build(root,db,row,work):
    verify_source(db,row);package=package_path(root,row)
    cmd(['git','clone','--quiet','--no-tags','--single-branch','--branch','main',REMOTE,str(work)])
    sha=cmd(['git','rev-parse','HEAD'],work)
    require(row['status']!='approved' or sha==row['checked_sha'],'Main changed after approval; prepare a new release')
    args=['python3','scripts/import-photo-handoff.py',str(package)]
    if row['gallery_only']:args.append('--gallery-only')
    cmd(args,work);cmd(args+['--write'],work)
    cmd(['node','scripts/build-place-cards.mjs'],work)
    cmd(['python3','scripts/check-site.py'],work)
    for check in sorted((work/'scripts').glob('check-*.mjs')):
        cmd(['node',str(check.relative_to(work))],work)
    cmd(['git','add','-A'],work)
    paths=cmd(['git','diff','--cached','--name-only'],work).splitlines()
    asset='editor-'+row['photo_id']
    require(paths,'No changes to publish')
    validate_paths(paths,asset)
    verify_search_outputs(work,paths)
    if (work/COMPACT_CATALOG).is_file():
        require(COMPACT_CATALOG in paths,'Missing generated compact catalogue update')
    require('data/catalog.js' in paths and 'media/photos/'+asset+'.webp' in paths and 'media/photos/'+asset+'-thumb.webp' in paths,'Incomplete release changes')
    tree=cmd(['git','write-tree'],work)
    summary=cmd(['git','diff','--cached','--stat'],work)
    require(len(summary)<20000,'Too many changed files')
    return sha,tree,summary
def process(root,db,row,submit):
    old='checking' if row['status']=='queued' else 'submitting'
    external=False
    try:
        if old=='submitting' and not submit:
            transition(db,row['id'],old,'approved');return
        with tempfile.TemporaryDirectory(prefix='hoper-release-') as tmp:
            work=Path(tmp)/'repo'
            sha,tree,summary=build(root,db,row,work)
            if old=='checking':
                transition(db,row['id'],old,'review',checked_sha=sha,tree_sha=tree,summary=summary);return
            require(tree==row['tree_sha'],'Preview differs from approved content')
            verify_source(db,row)
            # Check remote revision once more before any public write.
            remote=cmd(['git','ls-remote',REMOTE,'refs/heads/main']).split()
            require(remote and remote[0]==sha,'Main changed before submission')
            branch='editor/photo-'+row['id']
            cmd(['git','-c','user.name=Prikhoperye editor','-c','user.email=editor@users.noreply.github.com','commit','-m','Add reviewed photograph to place galleries'],work)
            # From here an ambiguous network failure requires manual reconciliation.
            external=True
            cmd(['git','push','origin','HEAD:refs/heads/'+branch],work,auth=True)
            cmd(['gh','pr','create','--repo',REPO,'--base','main','--head',branch,'--draft','--title','Добавить проверенную фотографию','--body','Фото прошло редакционную проверку и локальные тесты. Проверьте изменения и CI. Автоматическое объединение отключено.'],work,auth=True)
            pr=json.loads(cmd(['gh','pr','view',branch,'--repo',REPO,'--json','number,state,isDraft,headRefName'],work,auth=True))
            require(pr['state']=='OPEN' and pr['isDraft'] and pr['headRefName']==branch and type(pr['number']) is int,'Unexpected pull request')
            transition(db,row['id'],old,'draft',pr_number=pr['number'])
    except Exception as e:
        # Do not place subprocess logs, credentials or private content in the database.
        transition(db,row['id'],old,'attention' if external else 'failed',summary=str(e)[:1000] if isinstance(e,RuntimeError) else 'Не удалось подготовить выпуск; требуется проверка оператора.')
def checked_site(site):
    require(site in ALLOWED_SITES,'Unsupported public origin')
    remote=cmd(['git','ls-remote',REMOTE,'refs/heads/main']).split()
    require(len(remote)==2 and re.fullmatch('[a-f0-9]{40}',remote[0]) and remote[1]=='refs/heads/main','Cannot verify main revision')
    raw=read_exact_https('https://raw.githubusercontent.com/'+REPO+'/'+remote[0]+'/CNAME',1024)
    host=raw.decode('utf-8').strip().lower()
    require('https://'+host==site,'Configured origin differs from main CNAME; pause reconciliation')
    return site

def reconcile(root,db,job,site=SITE):
    row=db.execute('SELECT * FROM release_jobs WHERE id=?',(job,)).fetchone()
    require(row and row['status'] in ('draft','merged','attention'),'No reconcilable job')
    branch='editor/photo-'+job
    pr=json.loads(cmd(['gh','pr','view',branch,'--repo',REPO,'--json','number,state,headRefName'],auth=True))
    require(pr['headRefName']==branch and type(pr['number']) is int,'Unexpected PR')
    old=row['status']
    if pr['state']=='CLOSED':
        transition(db,job,old,'cancelled',pr_number=pr['number']);return
    if pr['state']=='OPEN':
        if old=='attention':transition(db,job,old,'draft',pr_number=pr['number'])
        return
    require(pr['state']=='MERGED','Unknown PR state')
    site=checked_site(site)
    if old!='merged':transition(db,job,old,'merged',pr_number=pr['number'])
    # Do not mark the whole intake as published: it can contain other photos/text.
    import zipfile
    with zipfile.ZipFile(package_path(root,row)) as z:m=json.loads(z.read('photo-release.json'))
    for f in m['files']:
        require(re.fullmatch(r'media/photos/editor-[a-f0-9]{32}(?:-thumb)?\.webp',f['path']),'Invalid live path')
        data=read_exact_https(site+'/'+f['path'],8*1024*1024)
        require(hashlib.sha256(data).hexdigest()==f['sha256'],'Live file not deployed yet')
    for t in m['targets']:
        require(re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*',t['place_id']),'Invalid live place')
        url=site+'/mesta/'+t['place_id']+'/'
        require(m['asset'].encode() in read_exact_https(url,4*1024*1024),'Live gallery not deployed yet')
    transition(db,job,'merged','live')
def main():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('--data',required=True,type=Path);a.add_argument('--submit',action='store_true',help='Allow explicitly approved jobs to create draft PRs')
    a.add_argument('--reconcile',metavar='JOB')
    a.add_argument('--site-origin',choices=ALLOWED_SITES,default=SITE,help='Public canonical origin for live reconciliation; must match main CNAME')
    args=a.parse_args();root=args.data.resolve(strict=True)
    require((root/'editor.sqlite').is_file() and not (root/'editor.sqlite').is_symlink(),'Invalid private database')
    # Use the same private advisory lock as PHP; keep it for the entire worker lifetime.
    import fcntl
    lock_path=root/'service.lock'
    lock=os.fdopen(os.open(lock_path,os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600),'r+b')
    try:
        fcntl.flock(lock,fcntl.LOCK_SH|fcntl.LOCK_NB)
    except BlockingIOError:
        print('Maintenance lock active; worker skipped.');lock.close();return
    if (root/'maintenance.flag').exists() or (root/'maintenance.flag').is_symlink():
        print('Maintenance mode active; worker skipped.');lock.close();return
    db=sqlite3.connect(root/'editor.sqlite',timeout=10);db.row_factory=sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    if args.reconcile:
        require(re.fullmatch('[a-f0-9]{32}',args.reconcile),'Invalid job ID')
        reconcile(root,db,args.reconcile,args.site_origin);return
    row=claim(db,args.submit)
    if row:process(root,db,row,args.submit)
if __name__=='__main__':main()
