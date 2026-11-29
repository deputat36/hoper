#!/usr/bin/env python3
"""Offline site integrity audit. No external network requests or dependencies."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
import csv
import json
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DOMAIN = 'https://' + (ROOT / 'CNAME').read_text().strip()
HOST = urlsplit(DOMAIN).netloc
errors = []
warnings = []

def fail(message):
    errors.append(message)

def module(path):
    text = (ROOT / path).read_text(encoding='utf-8').strip()
    return json.loads(text.removeprefix('export default ').removesuffix(';'))

class Page(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.ids = []
        self.links = []
        self.canonicals = []
        self.title = 0
        self.h1 = 0
        self.description = []
        self.feed(path.read_text(encoding='utf-8'))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get('id'):
            self.ids.append(a['id'])
        if tag == 'title':
            self.title += 1
        if tag == 'h1':
            self.h1 += 1
        if tag == 'meta' and a.get('name', '').lower() == 'description':
            self.description.append(a.get('content', ''))
        if tag == 'link' and 'canonical' in a.get('rel', '').lower().split():
            self.canonicals.append(a.get('href', ''))
        for key in ('href', 'src', 'poster'):
            if a.get(key):
                self.links.append((tag, a[key]))

def public_path(file):
    relative = file.relative_to(ROOT).as_posix()
    return '/' + (relative[:-len('index.html')] if relative.endswith('index.html') else relative)

def target_file(path):
    path = (ROOT / unquote(path).lstrip('/')).resolve()
    if not path.is_relative_to(ROOT):
        return None
    if path.is_dir():
        path = path / 'index.html'
    return path if path.is_file() else None

sitemap = ET.parse(ROOT / 'sitemap.xml')
urls = [node.text for node in sitemap.findall('.//{*}loc')]
if len(urls) != len(set(urls)):
    fail('Sitemap contains duplicate URLs')
pages = {}
for file in ROOT.rglob('*.html'):
    if any(part.startswith('.') or part == 'node_modules' for part in file.relative_to(ROOT).parts):
        continue
    pages[file.resolve()] = Page(file)

for url in urls:
    if not url or not url.startswith(DOMAIN + '/'):
        fail('Invalid sitemap URL: ' + str(url))
        continue
    target = target_file(urlsplit(url).path)
    if target not in pages:
        fail('Missing sitemap HTML: ' + url)
        continue
    page = pages[target]
    if page.canonicals != [url]:
        fail('Canonical mismatch: ' + url)
    if page.title != 1 or page.h1 != 1 or len(page.description) != 1 or not page.description[0].strip():
        fail('Missing/duplicate title, H1 or description: ' + url)

links = 0
for file, page in pages.items():
    address = DOMAIN + public_path(file)
    duplicates = [key for key, n in Counter(page.ids).items() if n > 1]
    if duplicates:
        fail(f'{public_path(file)}: duplicate IDs {duplicates}')
    for tag, value in page.links:
        if value.strip().lower().startswith('javascript:'):
            fail(f'{public_path(file)}: javascript URL')
            continue
        resolved = urlsplit(urljoin(address, value))
        if resolved.scheme not in ('http', 'https') or resolved.netloc != HOST:
            continue
        links += 1
        target = target_file(resolved.path)
        if target is None:
            fail(f'{public_path(file)}: missing local resource {value}')
        elif resolved.fragment and target in pages:
            fragment = unquote(resolved.fragment)
            if fragment not in pages[target].ids:
                # Some JS views create anchors only after loading. Keep visible, not a release blocker.
                warnings.append(f'{public_path(file)}: unresolved static fragment {value}')

catalog = module('data/catalog.js')
sources = module('data/place-sources.js')
places = catalog['places']
ids = {p['id'] for p in places}
if len(ids) != len(places):
    fail('Duplicate catalog IDs')
with (ROOT / 'data/places.csv').open(encoding='utf-8-sig', newline='') as stream:
    rows = list(csv.DictReader(stream, delimiter=';'))
if len(rows) != len(ids) or {r['ID'] for r in rows} != ids:
    fail('Catalog and CSV IDs differ')
for p in places:
    if not sources.get(p['id']):
        fail(f"{p['id']}: no public sources")
    if DOMAIN + p['path'] not in urls:
        fail(f"{p['id']}: missing sitemap entry")
for r in catalog['routes']:
    if any(stop not in ids for stop in r['stops']):
        fail(f"{r['id']}: orphan route stop")

for message in sorted(set(warnings)):
    print('WARN:', message)
for message in sorted(set(errors)):
    print('ERROR:', message, file=sys.stderr)
print(f'{len(pages)} HTML; {len(urls)} sitemap URLs; {links} local links; '
      f'{len(places)} places; {len(set(warnings))} warnings; {len(set(errors))} errors')
sys.exit(bool(errors))
