#!/usr/bin/env python3
"""Verify backup contents and restore behavior without real editorial data."""
import hashlib
import importlib.util
import sqlite3
import tempfile
from pathlib import Path
spec=importlib.util.spec_from_file_location('maint',Path(__file__).with_name('maintenance.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def rejected(fn):
    try:fn()
    except RuntimeError:return
    raise AssertionError('Expected rejection')
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);src=root/'private';src.mkdir(mode=0o700)
    for d in (*m.DIRS,'sessions'):(src/d).mkdir(mode=0o700)
    pid='a'*32;gen='b'*32;job='c'*32
    original=b'original fixture';package=b'package fixture'
    (src/'photos'/pid).write_bytes(original)
    for suffix in ('.webp','-thumb.webp'):(src/'derivatives'/(pid+'-'+gen+suffix)).write_bytes(b'derivative fixture')
    (src/'release-queue'/(job+'.zip')).write_bytes(package)
    (src/'sessions'/'sess_fixture').write_text('must not restore')
    db=sqlite3.connect(src/'editor.sqlite')
    db.executescript('CREATE TABLE photos(id TEXT,sha256 TEXT);CREATE TABLE photo_derivatives(photo_id TEXT,generation TEXT);CREATE TABLE release_jobs(id TEXT,package_sha TEXT);')
    db.execute('INSERT INTO photos VALUES(?,?)',(pid,hashlib.sha256(original).hexdigest()))
    db.execute('INSERT INTO photo_derivatives VALUES(?,?)',(pid,gen))
    db.execute('INSERT INTO release_jobs VALUES(?,?)',(job,hashlib.sha256(package).hexdigest()))
    db.commit();db.close()
    dst=root/'backup';m.backup(src,dst)
    assert not (dst/'sessions').exists()
    restored=root/'restored';m.restore(dst,restored)
    assert not list((restored/'sessions').iterdir())
    assert m.inventory(src)==m.inventory(restored)
    rejected(lambda:m.restore(dst,restored))
    rejected(lambda:m.backup(src,src/'nested'))
    (dst/'photos'/pid).write_bytes(b'changed')
    rejected(lambda:m.restore(dst,root/'tampered'))
    assert not (root/'tampered').exists()
    (src/'photos'/pid).write_bytes(b'changed')
    rejected(lambda:m.backup(src,root/'bad-backup'))
print('Private backup and restore: OK')
