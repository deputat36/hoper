#!/usr/bin/env python3
"""Stage committed public bytes and optionally probe/enable the browser Tiles key.

This keeps the current public inventory, including existing docs/scripts/tools,
until their separate migration is approved. No checkout or private server files
are copied. No key is written to Git or printed to logs.
"""
import argparse
import hashlib
import io
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import tarfile
import tempfile
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[2]
HOST = 'prikhoperye.tosborisoglebsk.ru'
EXCLUDE = {'.github', 'editor-server', 'editor-preview', 'private'}
ROOT_NAMES = {'.nojekyll', 'CNAME', 'robots.txt', 'sitemap.xml'}
ROOT_SUFFIX = {'.html', '.js', '.css'}
PUBLIC_DIRS = {
    'afisha': {'.html'}, 'avtory': {'.html'}, 'goroda': {'.html'},
    'istoriya': {'.html'}, 'lyudi': {'.html'}, 'marshruty': {'.html'},
    'media-library': {'.html'}, 'mesta': {'.html'}, 'partneram': {'.html'},
    'podborki': {'.html'}, 'poisk': {'.html'}, 'pomoch': {'.html'},
    'sravnenie': {'.html'}, 'stati': {'.html'}, 'temy': {'.html'},
    'territorii': {'.html'}, 'travel-backup': {'.html'},
    'uslugi': {'.html'}, 'video': {'.html'},
    'data': {'.js', '.json', '.csv'},
    'media': {'.svg', '.png', '.webp', '.jpg', '.jpeg', '.gif', '.avif', '.ico'},
    'fonts': {'.woff2', '.woff', '.txt', '.ttf', '.otf'},
    'docs': {'.json', '.md'}, 'scripts': {'.json', '.mjs', '.py'},
    'tools': {'.html', '.js', '.css'},
}
REQUIRED = ROOT_NAMES | {
    'index.html', '404.html', 'app.js', 'style.css', 'data/catalog.js',
    'data/catalog-compact.js', 'map-provider-config.js',
    'media/yandex-tiles-logo-ru.svg', 'scripts/check-site.py',
    'scripts/check-live-site.py',
}
KEY_NAME = 'HOPER_YANDEX_TILES_CLIENT_KEY'
OFF = "/* The publishing step may replace the disabled config in its artifact. */\nexport const yandexClientConfig = Object.freeze({ enabled: false, key: '' });\n"

def git(*args, root=ROOT):
    return subprocess.check_output(['git', *args], cwd=root)

def inventory(sha, root=ROOT):
    selected = set()
    for entry in git('ls-tree', '-r', '-z', sha, root=root).decode('utf-8').split('\0'):
        if not entry:
            continue
        meta, name = entry.split('\t', 1)
        mode, kind, _ = meta.split(' ')
        p = PurePosixPath(name)
        if p.is_absolute() or '..' in p.parts or '\\' in name or not p.parts:
            raise ValueError('Unsafe tracked path')
        if p.parts[0] in EXCLUDE:
            continue
        if kind != 'blob' or mode not in {'100644', '100755'}:
            raise ValueError('Non-regular public entry: ' + name)
        if any(part.startswith('.') for part in p.parts) and name != '.nojekyll':
            raise ValueError('Unexpected hidden public path: ' + name)
        if len(p.parts) == 1:
            allowed = name in ROOT_NAMES or p.suffix.lower() in ROOT_SUFFIX
        else:
            allowed = p.suffix.lower() in PUBLIC_DIRS.get(p.parts[0], set())
        if not allowed:
            raise ValueError('Unreviewed public path: ' + name)
        selected.add(name)
    if not REQUIRED <= selected:
        raise ValueError('Incomplete public artifact')
    return selected

def stage(dest, root=ROOT):
    root, dest = root.resolve(), dest.resolve()
    if dest.exists() or dest == root or root in dest.parents:
        raise ValueError('Artifact must be a new directory outside the checkout')
    sha = git('rev-parse', '--verify', 'HEAD^{commit}', root=root).decode().strip()
    selected = inventory(sha, root)
    tops = sorted({PurePosixPath(p).parts[0] for p in selected})
    raw = git('archive', '--format=tar', sha, '--', *tops, root=root)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix='.hoper-pages-', dir=dest.parent))
    try:
        with tarfile.open(fileobj=io.BytesIO(raw)) as archive:
            seen = set()
            dirs = {str(parent) for name in selected for parent in PurePosixPath(name).parents if str(parent) != '.'}
            for member in archive.getmembers():
                name = member.name.rstrip('/')
                if member.isdir() and name in dirs:
                    continue
                if not member.isfile() or name not in selected or name in seen:
                    raise ValueError('Unexpected archive entry')
                seen.add(name)
            if seen != selected:
                raise ValueError('Archive differs from tracked inventory')
            archive.extractall(tmp, filter='data')
        if (tmp / 'CNAME').read_text().strip() != HOST:
            raise ValueError('Unexpected public domain; review separately')
        if (tmp / 'map-provider-config.js').read_text() != OFF:
            raise ValueError('Committed map configuration must remain OFF')
        tmp.rename(dest)
    finally:
        if tmp.exists():
            shutil.rmtree(tmp)
    print(f'Public artifact: {len(selected)} tracked files at {sha}')
    return selected

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def probe(key, opener=None):
    """One visible-area tile request, no redirect, no URL or key logging."""
    if not key or not re.fullmatch(r'[A-Za-z0-9._-]{8,256}', key):
        return False, 'KEY_MISSING_OR_INVALID_FORMAT'
    query = urlencode({
        'x': 5053, 'y': 2729, 'z': 13, 'lang': 'ru_RU', 'l': 'map',
        'projection': 'web_mercator', 'scale': 1, 'maptype': 'map',
        'apikey': key,
    })
    request = Request('https://tiles.api-maps.yandex.ru/v1/tiles/?' + query, headers={
        'Referer': 'https://' + HOST + '/',
        'User-Agent': 'Prikhoperye-Tiles-Preflight/1.0',
    })
    try:
        opener = opener or build_opener(NoRedirect())
        with opener.open(request, timeout=15) as response:
            data = response.read(1024 * 1024 + 1)
            if response.status != 200 or response.headers.get_content_type() != 'image/png':
                return False, 'TILE_NOT_PNG'
            if not (8 < len(data) <= 1024 * 1024 and data.startswith(b'\x89PNG\r\n\x1a\n')):
                return False, 'INVALID_TILE_BYTES'
        return True, 'TILE_HTTP_200_PNG'
    except Exception:
        # HTTPError/URLError can embed the URL and credential. Never print them.
        return False, 'TILE_REQUEST_FAILED'

def activate(dest, key):
    ok, status = probe(key)
    print('Yandex preflight: ' + status)
    if not ok:
        print('Yandex remains OFF; the public OSM/scheme artifact is unchanged.')
        return False
    env = dict(os.environ, **{KEY_NAME: key})
    subprocess.run(
        ['python', str(ROOT / 'scripts/stage-yandex-map-config.py'), str(dest)],
        env=env, check=True, stdout=subprocess.DEVNULL,
    )
    return True

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('artifact', type=Path, nargs='?')
    parser.add_argument('--probe-only', action='store_true')
    parser.add_argument('--activate', action='store_true')
    args = parser.parse_args()
    key = os.environ.get(KEY_NAME, '')
    if args.probe_only:
        ok, status = probe(key)
        print('Yandex preflight: ' + status)
        raise SystemExit(0 if ok else 1)
    if args.artifact is None:
        parser.error('An artifact path is required')
    dest = args.artifact.resolve()
    stage(dest)
    enabled = activate(dest, key) if args.activate else False
    digest = hashlib.sha256((dest / 'map-provider-config.js').read_bytes()).hexdigest()
    if output := os.environ.get('GITHUB_OUTPUT'):
        with open(output, 'a', encoding='utf-8') as file:
            file.write(f'yandex_enabled={str(enabled).lower()}\nconfig_digest={digest}\n')
    print('Yandex public artifact state: ' + ('ON' if enabled else 'OFF'))

if __name__ == '__main__':
    main()
