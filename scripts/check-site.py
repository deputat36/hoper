#!/usr/bin/env python3
"""Offline site integrity audit. No external network requests or dependencies."""
from collections import Counter, defaultdict, deque
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
from urllib.robotparser import RobotFileParser
import csv
import json
import re
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DOMAIN = 'https://' + (ROOT / 'CNAME').read_text().strip()
HOST = urlsplit(DOMAIN).netloc
errors = []
warnings = []
RETIRED_MUSEUM_HOST = re.compile(r'https?://(?:www\.)?bormus\.ru(?=[:/?#\s"\x27<]|$)', re.IGNORECASE)

def fail(message):
    errors.append(message)

def check_retired_links(path, source):
    if RETIRED_MUSEUM_HOST.search(source):
        fail(f'Retired museum URL: {path.relative_to(ROOT)}')

def module(path):
    text = (ROOT / path).read_text(encoding='utf-8').strip()
    return json.loads(text.removeprefix('export default ').removesuffix(';'))

def srcset_urls(value):
    # The URL token may contain commas, including the separator in a data URL.
    while value := value.lstrip(' ,\t\n\f\r'):
        tokens = value.split(maxsplit=1)
        url = tokens[0]
        if len(tokens) == 1:
            yield url.rstrip(',')
            break
        yield url.rstrip(',')
        value = tokens[1] if url.endswith(',') else tokens[1].partition(',')[2]

class Page(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.ids = []
        self.links = []
        self.canonicals = []
        self.title = 0
        self.title_text = []
        self.h1 = 0
        self.description = []
        self.meta = {}
        self.schema = []
        self.capture = None
        source = path.read_text(encoding='utf-8')
        check_retired_links(path, source)
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get('id'):
            self.ids.append(a['id'])
        if tag == 'title':
            self.title += 1
            self.capture = self.title_text
        if tag == 'h1':
            self.h1 += 1
        if tag == 'meta' and a.get('name', '').lower() == 'description':
            self.description.append(a.get('content', ''))
        if tag == 'meta' and (key := a.get('property') or a.get('name')):
            self.meta[key.lower()] = a.get('content', '')
        if tag == 'script' and a.get('type') == 'application/ld+json':
            self.schema.append([])
            self.capture = self.schema[-1]
        if tag == 'link' and 'canonical' in a.get('rel', '').lower().split():
            self.canonicals.append(a.get('href', ''))
        for key in ('href', 'src', 'poster'):
            if a.get(key):
                self.links.append((tag, a[key]))
        for url in srcset_urls(a.get('srcset', '')):
            self.links.append((tag, url))

    def handle_data(self, data):
        if self.capture is not None:
            self.capture.append(data)

    def handle_endtag(self, tag):
        if tag in ('title', 'script'):
            self.capture = None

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
for file in (ROOT / 'data').rglob('*'):
    if file.is_file() and file.suffix in ('.js', '.json', '.csv'):
        check_retired_links(file, file.read_text(encoding='utf-8'))

robots = RobotFileParser()
robots.parse((ROOT / 'robots.txt').read_text().splitlines())
if DOMAIN + '/sitemap.xml' not in (robots.site_maps() or []):
    fail('robots.txt does not reference the canonical sitemap')
# Utility pages are navigational tools, not search-engine landing pages.
# Check the policy in both directions: the sitemap check below also rejects
# indexed landing pages that accidentally acquire noindex.
for utility_url in ('/404.html', '/poisk/', '/sravnenie/', '/travel-backup/'):
    utility_file = target_file(utility_url)
    utility_page = pages.get(utility_file)
    if utility_page is None:
        fail('Missing utility page: ' + utility_url)
        continue
    directives = re.split(r'[\s,]+', utility_page.meta.get('robots', '').lower())
    if 'noindex' not in directives:
        fail('Utility page must remain noindex: ' + utility_url)
    if DOMAIN + utility_url in urls:
        fail('Utility page must not appear in sitemap: ' + utility_url)

indexable = {}
titles, descriptions = defaultdict(list), defaultdict(list)
for url in urls:
    if not url or not url.startswith(DOMAIN + '/'):
        fail('Invalid sitemap URL: ' + str(url))
        continue
    target = target_file(urlsplit(url).path)
    if target not in pages:
        fail('Missing sitemap HTML: ' + url)
        continue
    page = pages[target]
    indexable[target] = url
    if page.canonicals != [url]:
        fail('Canonical mismatch: ' + url)
    if page.title != 1 or page.h1 != 1 or len(page.description) != 1 or not page.description[0].strip():
        fail('Missing/duplicate title, H1 or description: ' + url)
    title = ' '.join(''.join(page.title_text).split())
    if not title:
        fail('Empty title: ' + url)
    titles[title].append(url)
    if page.description:
        descriptions[' '.join(page.description[0].split())].append(url)
    if page.meta.get('og:url') != url:
        fail('Open Graph URL mismatch: ' + url)
    og_image = urlsplit(page.meta.get('og:image', ''))
    if og_image.scheme != 'https' or og_image.netloc != HOST or not target_file(og_image.path):
        fail('Open Graph image missing: ' + url)
    if 'noindex' in page.meta.get('robots', '').lower() or any(
        not robots.can_fetch(bot, url) for bot in ('Googlebot', 'YandexBot')
    ):
        fail('Sitemap URL is blocked: ' + url)
    websites = []
    for script in page.schema:
        try:
            schema = json.loads(''.join(script))
            if not isinstance(schema, dict) or not schema.get('@context'):
                raise ValueError('Missing context')
            for item in schema.get('@graph', [schema]):
                item_type = item.get('@type')
                if item_type == 'WebSite' or (isinstance(item_type, list) and 'WebSite' in item_type):
                    websites.append(item)
                if item.get('@type') != 'BreadcrumbList':
                    continue
                crumbs = item['itemListElement']
                if [crumb['position'] for crumb in crumbs] != list(range(1, len(crumbs) + 1)):
                    raise ValueError('Invalid breadcrumb order')
                for crumb in crumbs:
                    if (link := crumb.get('item')) and (
                        urlsplit(link).netloc != HOST or not target_file(urlsplit(link).path)
                    ):
                        raise ValueError('Invalid breadcrumb URL')
        except (ValueError, TypeError, KeyError, AttributeError) as error:
            fail(f'Invalid structured data: {url} ({error})')
    if url == DOMAIN + '/':
        if len(websites) != 1:
            fail('Homepage must have exactly one WebSite node')
        else:
            website = websites[0]
            if (
                website.get('url') != url
                or website.get('name') != 'Прихопёрье — народный путеводитель'
                or website.get('name') != page.meta.get('og:site_name')
                or website.get('alternateName') != 'Прихопёрье'
            ):
                fail('Homepage WebSite name or URL does not match the site identity')

for label, groups in [('title', titles), ('description', descriptions)]:
    for group in groups.values():
        if len(group) > 1:
            fail(f'Duplicate {label}: ' + ', '.join(group))

links = 0
edges = defaultdict(set)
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
            continue
        if tag == 'a' and target in indexable:
            edges[file].add(target)
        if resolved.fragment and target in pages and unquote(resolved.fragment) not in pages[target].ids:
            # Some JS views create anchors only after loading. Keep visible, not a release blocker.
            warnings.append(f'{public_path(file)}: unresolved static fragment {value}')

reached = {ROOT / 'index.html'}
queue = deque(reached)
while queue:
    for target in edges[queue.popleft()]:
        if target not in reached:
            reached.add(target)
            queue.append(target)
for url in sorted(indexable[file] for file in indexable.keys() - reached):
    fail('No static navigation path from home: ' + url)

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
csv_by_id = {r['ID']: r for r in rows}
for p in places:
    row = csv_by_id.get(p['id'])
    if row is not None and row.get('Адрес') != (p.get('address') or ''):
        fail(f"{p['id']}: CSV address differs from catalog")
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
