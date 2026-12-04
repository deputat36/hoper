#!/usr/bin/env python3
"""Preview or apply a publication-only patch in an isolated Git checkout."""
import argparse
import csv
import io
import json
import re
import shutil
import subprocess
import tempfile
from html import escape, unescape
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
CATEGORIES = dict(nature=('Природа', 'priroda'), museums=('Музеи', 'muzei'),
                  history=('История', 'istoriya'), culture=('Культура', 'kultura'),
                  leisure=('Досуг', 'dosug'), stay=('Ночлег', 'nochleg'))
REGIONS = {'Воронежская область': 'voronezhskaya-oblast', 'Тамбовская область': 'tambovskaya-oblast',
           'Саратовская область': 'saratovskaya-oblast', 'Волгоградская область': 'volgogradskaya-oblast'}
BGO_INDEXES = {'Борисоглебск': 'borisoglebsk', 'Чигорак': 'chigorak', 'Губари': 'gubari',
               'село Калинино': 'kalinino-selo', 'Макашевка': 'makashevka', 'Третьяки': 'tretyaki',
               'Тюковка': 'tyukovka'}
ACCESS = {'outdoor': 'На открытом воздухе', 'schedule': 'По расписанию',
          'booking': 'По записи', 'restricted': 'Особый режим', 'verify': 'Условия посещения уточняются'}
CARD_FIELDS = {'id', 'name', 'category', 'region', 'area', 'locality', 'address',
               'intro', 'see', 'visit', 'access'}
OPTIONAL_CARD_FIELDS = {'official', 'lodgingType', 'aliases', 'intents'}
KEY = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def load_module(path):
    return json.loads(path.read_text().strip().removeprefix('export default ').removesuffix(';'))


def json_text(value, compact=False):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':') if compact else None,
                      indent=None if compact else 2).replace('<', '\\u003c')


def url_ok(url):
    parsed = urlsplit(url)
    return parsed.scheme == 'https' and parsed.hostname and not parsed.username and not parsed.password


def listing(place):
    category = place['category']
    return (f'<li class="guide-list-item" style="--tone:var(--{category})">'
            f'<span class="guide-list-icon"><svg class="icon" aria-hidden="true"><use href="#i-{category}"/></svg></span>'
            f'<div><h3><a href="{place["path"]}">{escape(place["name"])}</a></h3>'
            f'<p class="guide-list-location">{escape(place["locality"])}</p><p>{escape(place["intro"])}</p></div></li>')


def new_page(place, shell, domain, related):
    path, name, category = place['path'], escape(place['name']), place['category']
    canonical = domain + path
    lead = escape(place['intro'])
    head = shell.split('<head>', 1)[1].split('</head>', 1)[0]
    head = re.sub(r'<script type="application/ld\+json">[\s\S]*?</script>', '', head)
    replacements = {
        'title': f'<title>{name} | Прихопёрье</title>',
        'description': f'<meta name="description" content="{lead}">',
        'canonical': f'<link rel="canonical" href="{canonical}">',
        'og:title': f'<meta property="og:title" content="{name} | Прихопёрье">',
        'og:url': f'<meta property="og:url" content="{canonical}">',
        'og:description': f'<meta property="og:description" content="{lead}">',
    }
    head = '\n'.join(next((value for key, value in replacements.items()
                           if f'"{key}"' in line or (key == 'title' and line.startswith('<title>'))), line)
                     for line in head.split('\n'))
    schema = {'@context': 'https://schema.org', '@graph': [{
        '@type': 'Place', '@id': canonical + '#place', 'url': canonical, 'name': place['name'],
        'description': place['intro'], 'address': {'@type': 'PostalAddress',
        'addressRegion': place['region'], 'addressCountry': 'RU',
        **({'addressLocality': place['locality']} if place['locality'] != place['area'] else {}),
        **({'streetAddress': place['address']} if place['address'] else {})}}, {
        '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': i, 'name': title, 'item': domain + url}
            for i, (title, url) in enumerate((('Прихопёрье', '/'), ('Места', '/mesta/'), (place['name'], path)), 1)
        ]}]}
    prefix = shell.split('<main id="guide-content"', 1)[0]
    prefix = prefix.split('<head>', 1)[0] + '<head>' + head + '\n' + (
        f'<script type="application/ld+json">{json_text(schema, True)}</script>\n'
        '<script type="module" src="/guide-actions.js?v=places-1"></script>\n</head>'
    ) + prefix.split('</head>', 1)[1]
    region = REGIONS[place['region']]
    label, theme = CATEGORIES[category]
    nearby = ('<section class="guide-section"><h2>Связанные места</h2><ul class="guide-list">'
              + ''.join(map(listing, related)) + '</ul></section>') if related else ''
    return prefix + f'''<main id="guide-content" class="guide wrap">
<nav class="breadcrumbs" aria-label="Путь по сайту"><ol><li><a href="/">Прихопёрье</a></li><li><a href="/mesta/">Места</a></li><li aria-current="page">{name}</li></ol></nav>
<article class="guide-article place-page" style="--tone:var(--{category})">
<div class="guide-heading place-heading"><p class="guide-kicker">{label}</p><h1>{name}</h1><p class="guide-lead">{lead}</p></div>
<div class="guide-detail-grid place-detail-grid">
<!-- place-visit:start --><!-- place-visit:end -->
<div class="guide-main place-content">
<!-- place-sections:start --><!-- place-sections:end -->
<section class="guide-section" aria-labelledby="highlights-h"><h2 id="highlights-h">Что посмотреть</h2><p>{escape(place['see'])}</p></section>
<section class="guide-section place-plan" aria-labelledby="planning-h"><h2 id="planning-h">Перед поездкой</h2><p>{escape(place['visit'])}</p></section>
<section class="guide-section" aria-labelledby="sources-h"><h2 id="sources-h">Источники и ссылки</h2></section>
</div></div>
{nearby}
<ul class="guide-tags"><li><a href="/temy/{theme}/">{label}</a></li><li><a href="/territorii/{region}/">{escape(place['region'])}</a></li></ul>
</article></main>
<footer''' + shell.split('</main>', 1)[1].split('<footer', 1)[1]


def append_directory(html, additions):
    start, end = '<!-- release-places:start -->', '<!-- release-places:end -->'
    if start in html:
        before, tail = html.split(start, 1)
        section, after = tail.split(end, 1)
        return before + start + section.replace('</ul>', additions + '</ul>', 1) + end + after
    section = f'{start}\n<section class="guide-section"><h2>Дополнения к каталогу</h2><ul class="guide-list">{additions}</ul></section>\n{end}\n'
    return html.replace('</main>', section + '</main>', 1)


def apply_patch(files, patch):
    required = {'base', 'sources', 'create', 'update'}
    require(required <= set(patch) <= required | {'relations'}, 'Expected a publication-only patch')
    catalog = load_module(files / 'data/catalog.js')
    source_index = load_module(files / 'data/place-sources.js')
    visits = json.loads((files / 'data/place-visits.json').read_text())
    places = {p['id']: p for p in catalog['places']}
    require(len(places) == len(catalog['places']), 'Duplicate catalog IDs')
    entries = patch['create'] + patch['update']
    require(all({'id', 'facts'} <= set(e) <= {'id', 'facts', 'action', 'previous_facts', 'search_terms', 'address'}
                for e in patch['update']), 'Unsupported update fields')
    require(len({entry['id'] for entry in entries}) == len(entries), 'Duplicate patch IDs')
    used_sources = set()
    related_ids = {}
    address_edits = {}

    def attach_source(key, sid):
        source = patch['sources'][sid]
        require(KEY.fullmatch(sid) and set(source) == {'url', 'label', 'checked'} and url_ok(source['url']),
                f'{key}: invalid public source')
        existing = visits['sources'].get(sid)
        require(existing is None or existing == source, f'{sid}: conflicting source metadata')
        visits['sources'][sid] = source
        public = source_index.setdefault(key, [])
        if all(source['url'] != old['url'] for old in public):
            public.append({k: source[k] for k in ('label', 'url')})
        used_sources.add(sid)

    for entry in patch['create']:
        require(KEY.fullmatch(entry['id']), 'Invalid new place ID')
        require(set(entry) <= {'id', 'place', 'facts', 'related'}, 'Unsupported create fields')
        place = entry['place']
        key = entry['id']
        require(CARD_FIELDS <= set(place) <= CARD_FIELDS | OPTIONAL_CARD_FIELDS and place['id'] == key,
                f'{key}: unexpected place fields')
        require(all(isinstance(value, str) for field, value in place.items()
                    if field not in {'aliases', 'intents'}), f'{key}: invalid place fields')
        require(all(isinstance(place.get(field, []), list) and
                    all(isinstance(item, str) and item.strip() for item in place.get(field, []))
                    for field in ('aliases', 'intents')), f'{key}: invalid aliases or intents')
        require(all(place[k].strip() for k in CARD_FIELDS - {'address'}), f'{key}: missing description or identity')
        require(place['category'] in CATEGORIES and place['region'] in REGIONS and place['access'] in ACCESS,
                f'{key}: invalid category, region or access')
        require(not place.get('official') or url_ok(place['official']), f'{key}: invalid official URL')
        if place['category'] == 'stay':
            require(place.get('lodgingType') in {'hotel', 'guesthouse', 'base'},
                    f'{key}: stay place requires a valid lodgingType')
        else:
            require('lodgingType' not in place, f'{key}: lodgingType is only valid for stay places')
        require(not any(p['name'].casefold() == place['name'].casefold() and p['locality'] == place['locality']
                        for p in places.values() if p['id'] != key), f'{key}: possible duplicate name')
        record = {'path': f'/mesta/{key}/', 'lat': None, 'lon': None, 'distanceKm': None,
                  'precision': 'unknown', 'nav': False, 'official': '', 'visual': '', 'intents': [],
                  **place}
        require(key not in places or places[key] == record, f'{key}: create conflicts with existing place')
        if key not in places:
            catalog['places'].append(record)
            places[key] = record
        related_ids[key] = entry.get('related', [])
    for entry in entries:
        key = entry['id']
        require(isinstance(key, str) and KEY.fullmatch(key) and key in places, f'Unknown or invalid ID: {key}')
        require(entry['facts'], f'{key}: missing facts')
        editorial = visits['places'].setdefault(key, {})
        target = editorial.setdefault('facts', {})
        previous_location = target.get('location')
        previous_facts = entry.get('previous_facts', {})
        require(set(previous_facts) <= set(entry['facts']), f'{key}: previous facts must have a replacement')
        terms = entry.get('search_terms', [])
        require(isinstance(terms, list) and all(isinstance(term, str) and term.strip() for term in terms),
                f'{key}: invalid search terms')
        if terms:
            places[key]['intents'] = list(dict.fromkeys([*places[key].get('intents', []), *terms]))
        action = entry.get('action')
        if action is not None:
            require({'label', 'source'} <= set(action) <= {'label', 'source', 'kind'}
                    and action['label'].strip() and ('kind' not in action or action['kind'] == 'map'),
                    f'{key}: invalid action')
            require(editorial.get('action', action) == action, f'{key}: conflicting action')
            editorial['action'] = action
        referenced_sources = []
        for field, fact in entry['facts'].items():
            require({'text', 'source'} <= set(fact) <= {'text', 'source', 'phone'} and fact['text'].strip(),
                    f'{key}: invalid fact {field}')
            previous = target.get(field)
            expected = previous_facts.get(field)
            if field in previous_facts:
                require(isinstance(expected, dict), f'{key}: invalid previous fact {field}')
            require(previous == fact or previous == expected, f'{key}: conflicting fact {field}')
            target[field] = fact
            referenced_sources.append(fact['source'])
        if 'address' in entry:
            edit = entry['address']
            require(isinstance(edit, dict) and set(edit) == {'previous', 'value', 'source', 'reviewed_pages'},
                    f'{key}: expected previous, value, source and reviewed_pages for address')
            old, new = edit['previous'], edit['value']
            require(all(isinstance(value, str) and value and value == value.strip()
                        and len(value.splitlines()) == 1 for value in (old, new)) and old != new,
                    f'{key}: expected two different nonempty single-line addresses')
            require(isinstance(edit['source'], str) and edit['source'] in patch['sources']
                    and entry['facts'].get('location', {}).get('source') == edit['source'],
                    f'{key}: address requires a location fact with the same source')
            place = places[key]
            already_applied = place.get('address') == new and previous_location == entry['facts']['location']
            require(place.get('address') == old or already_applied, f'{key}: conflicting address or source fact')
            linked_pages = {place['path'], *(route['path'] for route in catalog['routes'] if key in route['stops'])}
            reviewed = edit['reviewed_pages']
            require(isinstance(reviewed, list) and all(isinstance(page, str) for page in reviewed)
                    and sorted(reviewed) == sorted(linked_pages),
                    f'{key}: review card metadata and route stop labels: {", ".join(sorted(linked_pages))}')
            place['address'] = new
            address_edits[key] = edit
        if action is not None:
            referenced_sources.append(action['source'])
        for sid in dict.fromkeys(referenced_sources):
            attach_source(key, sid)
    for relation in patch.get('relations', []):
        require(set(relation) == {'from', 'to', 'type', 'source'}, 'Invalid public relation')
        start, end = relation['from'], relation['to']
        require(start in places and end in places and start != end, 'Unknown or identical related places')
        relations = visits.setdefault('relations', [])
        if relation not in relations:
            relations.append(relation)
        for key in (start, end):
            attach_source(key, relation['source'])
    require(used_sources == set(patch['sources']), 'Unreferenced public source')
    require(all(stop in places for r in catalog['routes'] for stop in r['stops']), 'Dangling route stop')
    require(all(len(ids) == len(set(ids)) and all(i in places and i != key for i in ids)
                for key, ids in related_ids.items()), 'Invalid related places')

    for file, obj in [('catalog.js', catalog), ('place-sources.js', source_index)]:
        (files / 'data' / file).write_text('export default ' + json_text(obj, True) + ';\n')
    (files / 'data/place-visits.json').write_text(json_text(visits) + '\n')

    domain = 'https://' + (ROOT / 'CNAME').read_text().strip()
    sitemap = files / 'sitemap.xml'
    xml = sitemap.read_text()
    directories = {}
    for entry in patch['create']:
        place = places[entry['id']]
        key = entry['id']
        path = files / f'mesta/{key}/index.html'
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(new_page(place, (ROOT / 'mesta/index.html').read_text(), domain,
                                     [places[i] for i in related_ids[key]]))
        location = f'<loc>{domain}{place["path"]}</loc>'
        if location not in xml:
            xml = xml.replace('</urlset>', f'<url>{location}</url></urlset>')
        indexes = ['mesta', f'territorii/{REGIONS[place["region"]]}', f'temy/{CATEGORIES[place["category"]][1]}']
        if place['region'] == 'Воронежская область' and place['area'] == 'Борисоглебский городской округ':
            locality_index = BGO_INDEXES.get(place['locality'])
            if locality_index:
                indexes.append(f'goroda/{locality_index}')
        for index in indexes:
            directories.setdefault(index, []).append(place)
    sitemap.write_text(xml)
    for index, additions in directories.items():
        path = files / index / 'index.html'
        path.parent.mkdir(parents=True, exist_ok=True)
        html = (ROOT / index / 'index.html').read_text()
        missing = [place for place in additions if f'href="{place["path"]}"' not in html]
        if missing:
            html = append_directory(html, ''.join(map(listing, missing)))
        path.write_text(html)

    path = files / 'data/places.csv'
    original = path.read_bytes().decode('utf-8-sig')
    lines = original.splitlines(keepends=True)
    reader = csv.reader(io.StringIO(original, newline=''), delimiter=';')
    header = next(reader)
    output = [lines[0]]
    previous = 1
    csv_ids = set()
    changed_ids = {entry['id'] for entry in entries} | {
        relation[edge] for relation in patch.get('relations', []) for edge in ('from', 'to')
    }

    def csv_row(values):
        stream = io.StringIO(newline='')
        csv.writer(stream, delimiter=';').writerow(values)
        return stream.getvalue()

    for row in reader:
        key = row[0]
        require(len(row) == len(header) and key not in csv_ids and key in places, f'Invalid CSV row: {key}')
        csv_ids.add(key)
        chunk = ''.join(lines[previous:reader.line_num])
        previous = reader.line_num
        if key in changed_ids:
            rewritten = False
            if key in address_edits:
                address_column = header.index('Адрес')
                edit = address_edits[key]
                require(row[address_column] in (edit['previous'], edit['value']),
                        f'{key}: conflicting CSV address')
                rewritten = row[address_column] != edit['value']
                row[address_column] = edit['value']
            url_column = header.index('Источники')
            urls = list(dict.fromkeys([*filter(None, row[url_column].split(' | ')),
                                       *(s['url'] for s in source_index[key])]))
            if row[url_column] != ' | '.join(urls):
                row[url_column] = ' | '.join(urls)
                rewritten = True
            if rewritten:
                chunk = csv_row(row)
        output.append(chunk)
    for entry in patch['create']:
        place = places[entry['id']]
        key = place['id']
        if key in csv_ids:
            continue
        output.append(csv_row([key, place['name'], CATEGORIES[place['category']][0], place['region'],
                               place['area'], place['locality'], place['address'], '', '', '', 'Уточняется',
                               ACCESS[place['access']], place['intro'], place['see'], place['visit'], '',
                               ' | '.join(s['url'] for s in source_index[key]), domain + place['path']]))
        csv_ids.add(key)
    require(csv_ids == set(places), 'CSV and catalog IDs differ')
    path.write_bytes(''.join(output).encode('utf-8-sig'))
    return set(directories)


def verify_address_changes(files, patch):
    for entry in patch['update']:
        if 'address' not in entry:
            continue
        key, edit = entry['id'], entry['address']
        html = (files / f'mesta/{key}/index.html').read_text()
        script = re.search(r'<script type="application/ld\+json">([\s\S]*?)</script>', html)
        require(script is not None, f'{key}: missing JSON-LD')
        node = json.loads(script[1])['@graph'][0]
        require(node.get('address', {}).get('streetAddress') == edit['value'],
                f'{key}: generated address does not match JSON-LD')
        for page in edit['reviewed_pages']:
            text = unescape((files / page.lstrip('/') / 'index.html').read_text())
            # A new address can legitimately contain the previous value as a prefix.
            require(edit['previous'] not in text.replace(edit['value'], ''),
                    f'{key}: previous address still appears on {page}; reconcile editorial text first')


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('patch', type=Path)
    args.add_argument('--write', action='store_true')
    options = args.parse_args()
    patch = json.loads(options.patch.read_text(encoding='utf-8'))
    require(re.fullmatch(r'[a-f0-9]{40}', patch['base']), 'Expected a full Git base SHA')
    base = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    if any('address' in entry for entry in patch['update']):
        require(base == patch['base'], f'Git HEAD changed to {base}; reconcile the address patch first')
    with tempfile.TemporaryDirectory(prefix='hoper-release-') as tmp:
        files = Path(tmp)
        for directory in ['data', 'scripts', 'mesta', 'pomoch', 'podborki', 'marshruty', 'goroda', 'territorii', 'avtory', 'video', 'afisha', 'temy', 'uslugi', 'media-library', 'lyudi', 'istoriya', 'stati', 'poisk']:
            shutil.copytree(ROOT / directory, files / directory)
        for file in ['index.html', 'sitemap.xml', 'trip.js', 'features.js', 'collections.js',
                     'collection-content.js', 'place-insights.js', 'relation-core.js', 'nearby.js', 'journey-recommendations.js', 'trip-readiness.js',
                     'app.js', 'style.css', 'guide.css', 'guide-actions.js', 'vk-videos.js', 'author-pages.js', 'video-library.js', 'event-core.js', 'events.js', 'search-portal-page.js']:
            shutil.copyfile(ROOT / file, files / file)
        directories = apply_patch(files, patch)
        subprocess.run(['node', '--input-type=module', '-e', "import catalog from './data/catalog.js'; import {validateFeatures} from './features.js'; import {validateRelations} from './relation-core.js'; import {readFile} from 'node:fs/promises'; const visits=JSON.parse(await readFile('./data/place-visits.json','utf8')); validateFeatures(catalog, visits); validateRelations(catalog, visits);"], cwd=files, check=True)
        subprocess.run(['node', 'scripts/build-place-cards.mjs'], cwd=files, check=True)
        verify_address_changes(files, patch)
        outputs = [files / 'index.html', files / 'sitemap.xml', files / 'pomoch/index.html',
                   files / 'search-portal-page.js', files / 'poisk/index.html',
                   files / 'app.js', files / 'style.css', files / 'guide.css', files / 'guide-actions.js', files / 'vk-videos.js',
                   files / 'marshruty/index.html', *(files / 'marshruty').glob('*/index.html'),
                   *(files / 'podborki').glob('*/index.html'),
                   files / 'avtory/index.html', *(files / 'avtory').glob('*/index.html'), files / 'video/index.html', files / 'afisha/index.html', files / 'uslugi/index.html', files / 'media-library/index.html', files / 'istoriya/index.html', files / 'stati/index.html', *(files / 'stati').glob('*/index.html'), files / 'lyudi/index.html', *(files / 'lyudi').glob('*/index.html'),
                   *(files / 'goroda').glob('*/index.html'),
                   files / 'territorii/index.html', *(files / 'territorii').glob('*/index.html'),
                   *list((files / 'data').iterdir()),
                   *list((files / 'mesta').glob('*/index.html')), *(files / i / 'index.html' for i in directories)]
        changes = []
        for path in dict.fromkeys(outputs):
            dest = ROOT / path.relative_to(files)
            if not dest.exists() or dest.read_bytes() != path.read_bytes():
                changes.append((path, dest))
        require(not changes or base == patch['base'], f'Git HEAD changed to {base}; reconcile the patch first')
        for path, dest in sorted(changes):
            print(dest.relative_to(ROOT))
            if options.write:
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(path, dest)
        print(f'{"Applied" if options.write else "Preview"}: {len(changes)} file(s).')


if __name__ == '__main__':
    main()
