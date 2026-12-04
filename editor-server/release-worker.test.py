#!/usr/bin/env python3
"""Exercise the CLI worker against a local throwaway main, without credentials or network writes."""
import hashlib
import importlib.util
import io
import json
import sqlite3
import subprocess
import tempfile
import zipfile
from pathlib import Path
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('release_worker',ROOT/'editor-server/release-worker.py')
w=importlib.util.module_from_spec(spec);spec.loader.exec_module(w)
# Live reconciliation must not follow redirects or trust a user-supplied host.
from unittest.mock import patch, MagicMock
from urllib.error import HTTPError
sha_fixture='c'*40
with patch.object(w,'cmd',return_value=sha_fixture+'\trefs/heads/main') as git_mock:
    for site in w.ALLOWED_SITES:
        with patch.object(w,'read_exact_https',return_value=(site.removeprefix('https://')+'\n').encode()) as read_mock:
            assert w.checked_site(site)==site
            read_mock.assert_called_once_with('https://raw.githubusercontent.com/'+w.REPO+'/'+sha_fixture+'/CNAME',1024)
    for site,raw in [(w.NEW_SITE,w.SITE.removeprefix('https://').encode()),(w.SITE,w.NEW_SITE.removeprefix('https://').encode()),(w.SITE,b'example.invalid')]:
        with patch.object(w,'read_exact_https',return_value=raw):
            try:w.checked_site(site)
            except RuntimeError:pass
            else:raise AssertionError('Mismatched canonical origin accepted')
    with patch.object(w,'read_exact_https') as read_mock:
        try:w.checked_site('https://evil.example')
        except RuntimeError:pass
        else:raise AssertionError('External origin accepted')
        read_mock.assert_not_called()
assert w.NoRedirect().redirect_request(None,None,301,'Moved',{},w.NEW_SITE) is None
opener=MagicMock()
opener.open.side_effect=HTTPError(w.SITE,301,'Moved',{},None)
with patch.object(w,'build_opener',return_value=opener) as factory:
    try:w.read_exact_https(w.SITE,1024)
    except HTTPError:pass
    else:raise AssertionError('Redirect accepted')
    assert isinstance(factory.call_args.args[0],w.NoRedirect)
    opener.open.assert_called_once_with(w.SITE,timeout=20)
res=MagicMock();res.status=200;res.geturl.return_value=w.SITE;res.read.return_value=b'12345'
opener.open.side_effect=None
opener.open.return_value.__enter__.return_value=res
with patch.object(w,'build_opener',return_value=opener):
    try:w.read_exact_https(w.SITE,4)
    except RuntimeError:pass
    else:raise AssertionError('Oversized response accepted')
    assert w.read_exact_https(w.SITE,5)==b'12345'
print('Live origin and redirect guards: OK')
def git(*args):
    return subprocess.check_output(['git',*args],cwd=ROOT,text=True).strip()
def image(w,h):
    b=io.BytesIO();Image.new('RGB',(w,h),(43,90,120)).save(b,format='WEBP');return b.getvalue()
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);(root/'release-queue').mkdir()
    remote=root/'remote.git'
    git('clone','--bare','--quiet',str(ROOT),str(remote))
    sha=git('rev-parse','HEAD')
    git('--git-dir='+str(remote),'update-ref','refs/heads/main',sha)
    w.REMOTE=str(remote)
    catalog=json.loads((ROOT/'data/catalog.js').read_text(encoding='utf-8').strip()[len('export default '):-1])
    target=next(p for p in catalog['places'] if p.get('cover'))
    pid='a'*32;asset='editor-'+pid;job='b'*32
    files={'media/photos/'+asset+'.webp':image(1000,500),'media/photos/'+asset+'-thumb.webp':image(520,260)}
    manifest={'schema':'prikhoperye-photo-handoff-v1','base':sha,'asset':asset,'title':'CI fixture only','caption':'CI fixture only','alt':'CI fixture only','author':'CI fixture only','year':'2026','rights':{'mode':'author_permission','code':'permission','source':None},'width':1000,'height':500,'thumbWidth':520,'thumbHeight':260,'targets':[{'place_id':target['id'],'preferred_cover':False,'expected_cover':target.get('cover')}],'files':[{'path':k,'sha256':hashlib.sha256(v).hexdigest()} for k,v in files.items()]}
    package=root/'release-queue'/(job+'.zip')
    with zipfile.ZipFile(package,'w') as z:
        z.writestr('photo-release.json',json.dumps(manifest))
        for name,data in files.items():z.writestr(name,data)
    db=sqlite3.connect(':memory:');db.row_factory=sqlite3.Row
    db.executescript("""
      CREATE TABLE release_jobs(id TEXT PRIMARY KEY, photo_id TEXT, inbox_id TEXT, status TEXT, created_at TEXT, updated_at TEXT, package_sha TEXT, base_sha TEXT, metadata_version INTEGER,links_version INTEGER,inbox_version INTEGER,generation TEXT,gallery_only INTEGER,checked_sha TEXT,tree_sha TEXT,summary TEXT,pr_number INTEGER);
      CREATE TABLE release_audit(job_id TEXT,created_at TEXT,status TEXT,actor TEXT);
      CREATE TABLE inbox(id TEXT,version INTEGER,state TEXT,rights TEXT);
      CREATE TABLE photos(id TEXT,inbox_id TEXT);
      CREATE TABLE photo_editorial(photo_id TEXT,version INTEGER);
      CREATE TABLE photo_links_revision(photo_id TEXT,version INTEGER);
      CREATE TABLE photo_derivatives(photo_id TEXT,generation TEXT);
    """)
    db.execute("INSERT INTO inbox VALUES('intake',2,'accepted','confirmed')")
    db.execute("INSERT INTO photos VALUES(?,'intake')",(pid,))
    db.execute("INSERT INTO photo_editorial VALUES(?,1)",(pid,))
    db.execute("INSERT INTO photo_links_revision VALUES(?,1)",(pid,))
    db.execute("INSERT INTO photo_derivatives VALUES(?,'gen')",(pid,))
    db.execute("INSERT INTO release_jobs VALUES(?,?,?,'queued','now','now',?,?,1,1,2,'gen',0,NULL,NULL,'',NULL)",(job,pid,'intake',hashlib.sha256(package.read_bytes()).hexdigest(),sha))
    db.commit()
    row=w.claim(db);assert row['status']=='queued'
    w.process(root,db,row,False)
    r=db.execute('SELECT * FROM release_jobs').fetchone()
    assert r['status']=='review',dict(r)
    assert r['checked_sha']==sha and r['tree_sha'] and 'data/catalog.js' in r['summary']
    w.transition(db,job,'review','approved')
    assert w.claim(db,False) is None,'Preview-only worker claimed approved job'
    row=w.claim(db,True)
    with tempfile.TemporaryDirectory() as tmp2:
        work=Path(tmp2)/'repo'
        new_sha,tree,summary=w.build(root,db,row,work)
        assert new_sha==sha and tree==r['tree_sha'] and summary==r['summary'],'Preview is not deterministic'
        paths=w.cmd(['git','diff','--cached','--name-only'],work).splitlines()
        assert w.COMPACT_CATALOG in paths
        try:w.validate_paths([*paths,'data/unrelated.json'],asset)
        except RuntimeError as err:assert str(err)=='Unexpected generated path; manual review required'
        else:raise AssertionError('Unrelated data file accepted')
        assert w.SEARCH_VERSION_FILES <= set(paths)
        for incomplete in [set(paths)-{'poisk/index.html'}, w.SEARCH_VERSION_FILES]:
            try:w.verify_search_outputs(work,incomplete)
            except RuntimeError as err:assert str(err)=='Incomplete generated search update'
            else:raise AssertionError('Incomplete search update accepted')
        with (work/'poisk/index.html').open('a',encoding='utf-8') as page:
            page.write('<!-- unrelated fixture edit -->')
        w.cmd(['git','add','poisk/index.html'],work)
        try:w.verify_search_outputs(work,paths)
        except RuntimeError:pass
        else:raise AssertionError('Unrelated search page edit accepted')
    w.transition(db,job,'submitting','approved')
    with db:db.execute("UPDATE inbox SET state='needs-source'")
    row=w.claim(db,True);w.process(root,db,row,True)
    assert db.execute('SELECT status FROM release_jobs').fetchone()[0]=='failed'
    assert len(git('--git-dir='+str(remote),'for-each-ref','refs/heads/editor').splitlines())==0,'Unexpected public branch'
print('Release worker local preview: OK')
