#!/usr/bin/env python3
"""Credential-free tests for the managed public artifact and tile probe."""
import hashlib
import importlib.util
import io
from email.message import Message
import os
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import parse_qs, urlsplit

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('public_pages', HERE / 'prepare-public-pages.py')
pages = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pages)
KEY = 'local-fake-key-not-a-credential'
PNG = b'\x89PNG\r\n\x1a\n' + b'fixture'
def require(value, reason):
    if not value:
        raise AssertionError(reason)
class Response(io.BytesIO):
    def __init__(self, data, status=200, content_type='image/png'):
        super().__init__(data)
        self.status = status
        self.headers = Message()
        self.headers['Content-Type'] = content_type
class Opener:
    def __init__(self, response=None, fail=False):
        self.response = response
        self.fail = fail
        self.count = 0
    def open(self, request, timeout):
        self.count += 1
        require(timeout == 15, 'bounded timeout')
        u = urlsplit(request.full_url)
        require(u.scheme == 'https' and u.netloc == 'tiles.api-maps.yandex.ru', 'trusted provider')
        require(u.path == '/v1/tiles/', 'exact provider path')
        require(request.get_header('Referer') == 'https://' + pages.HOST + '/', 'portal Referer')
        require(parse_qs(u.query)['apikey'] == [KEY], 'test key only')
        require(parse_qs(u.query)['projection'] == ['web_mercator'], 'projection')
        if self.fail:
            raise OSError('fixture failure with URL ' + request.full_url)
        return self.response
good = Opener(Response(PNG))
require(pages.probe(KEY, good) == (True, 'TILE_HTTP_200_PNG') and good.count == 1, 'one tile')
for opener, expected in (
    (Opener(Response(b'not png')), 'INVALID_TILE_BYTES'),
    (Opener(Response(PNG, content_type='text/html')), 'TILE_NOT_PNG'),
    (Opener(Response(PNG, status=403)), 'TILE_NOT_PNG'),
    (Opener(fail=True), 'TILE_REQUEST_FAILED'),
):
    require(pages.probe(KEY, opener) == (False, expected), 'fail closed without logging URL')
empty = Opener()
require(pages.probe('', empty) == (False, 'KEY_MISSING_OR_INVALID_FORMAT') and empty.count == 0, 'missing key: no requests')
def hashes(path):
    return {f.relative_to(path).as_posix(): hashlib.sha256(f.read_bytes()).hexdigest()
            for f in path.rglob('*') if f.is_file()}
with tempfile.TemporaryDirectory(prefix='hoper-public-test-') as tmp:
    target = Path(tmp) / 'public'
    selected = pages.stage(target)
    before = hashes(target)
    require(set(before) == selected, 'all and only reviewed public files')
    require((target / 'map-provider-config.js').read_text() == pages.OFF, 'OFF default')
    require(not any(p.split('/')[0] in pages.EXCLUDE for p in before), 'no private/server/workflow paths')
    # Compare every output file to the committed Git blob, not only path counts.
    tree = pages.git('ls-tree', '-r', '-z', 'HEAD').decode().split('\0')
    blobs = {line.split('\t', 1)[1]: line.split('\t', 1)[0].split(' ')[2]
             for line in tree if line}
    for path in selected:
        data = (target / path).read_bytes()
        digest = hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()
        require(digest == blobs[path], 'Git blob mismatch: ' + path)
    original_probe = pages.probe
    try:
        pages.probe = lambda _: (False, 'FIXTURE_REFUSAL')
        require(pages.activate(target, KEY) is False and hashes(target) == before,
                'refused key preserves exact OFF artifact')
        pages.probe = lambda _: (True, 'FIXTURE_SUCCESS')
        require(pages.activate(target, KEY), 'fixture activation')
        after = hashes(target)
        require(set(after) == selected, 'no path added')
        require({p for p in before if before[p] != after[p]} == {'map-provider-config.js'},
                'only map configuration changes')
        require(KEY in (target / 'map-provider-config.js').read_text(), 'fixture config staged')
        require(KEY not in (pages.ROOT / 'map-provider-config.js').read_text(), 'never edit checkout')
    finally:
        pages.probe = original_probe
    try:
        pages.stage(target)
    except ValueError:
        pass
    else:
        raise AssertionError('existing artifact must not be overwritten')
    # Test the original stage script refusal when an artifact lies inside Git.
    result = subprocess.run(
        ['python', str(pages.ROOT / 'scripts/stage-yandex-map-config.py'), str(pages.ROOT)],
        env={**os.environ, pages.KEY_NAME: KEY},
        stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    require(result.returncode != 0, 'checkout activation denied')
print('Managed Pages: exact Git inventory, OFF fallback, isolated activation, tile checks PASS')
