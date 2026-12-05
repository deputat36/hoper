#!/usr/bin/env python3
"""Prepare a reviewed place release as a Git patch without changing the checkout."""
import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    'sitemap.xml', 'search-portal-page.js', 'data/catalog.js', 'data/catalog-compact.js', 'data/entity-registry.js',
    'data/places.csv', 'data/place-sources.js', 'data/place-visits.json',
    'data/search-index.js', 'data/visit-readiness.js', 'data/place-insights-context.js',
    'data/journey-relations.js',
}
PAGES = re.compile(r'(?:mesta|goroda|territorii|temy|podborki|marshruty|pomoch|poisk)(?:/[a-z0-9-]+)?/index\.html')
TIMELINE = 'istoriya/index.html'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def run(cwd, *args):
    return subprocess.check_output(args, cwd=cwd)


def check_path(status, path):
    allowed = status in ('A', 'M') and (path in FILES or PAGES.fullmatch(path))
    require(allowed or (status == 'M' and path == TIMELINE), f'Out-of-scope change: {status} {path}')


def timeline_envelope(data):
    start = b'<!-- timeline:start -->'
    end = b'<!-- timeline:end -->'
    require(data.count(start) == 1 and data.count(end) == 1, 'Expected exactly one of each timeline marker')
    first = data.index(start) + len(start)
    last = data.index(end)
    require(first <= last, 'Invalid timeline marker order')
    return data[:first], data[last:]


def inventory(work):
    fields = run(work, 'git', 'diff', '--cached', '--name-status', '--no-renames', '-z').decode().split('\0')[:-1]
    result = []
    for status, path in zip(fields[::2], fields[1::2]):
        check_path(status, path)
        indexed = run(work, 'git', 'ls-files', '--stage', '--', path).decode()
        require(indexed.startswith('100644 '), f'Expected a regular public file: {path}')
        content = (work / path).read_bytes()
        if path == TIMELINE:
            original = run(work, 'git', 'ls-tree', 'HEAD', '--', path)
            require(original.startswith(b'100644 '), f'Expected a regular public file in base: {path}')
            before = run(work, 'git', 'show', f'HEAD:{path}')
            require(timeline_envelope(before) == timeline_envelope(content),
                    'Unexpected edit outside generated timeline')
        result.append({'path': path, 'status': status, 'sha256': digest(content)})
    return result


def digest(data):
    return hashlib.sha256(data).hexdigest()


def configure_profiles(work, patch, profiles):
    require(isinstance(profiles, dict), 'Expected an object for profiles')
    if not profiles:
        return
    new_ids = {entry['id'] for entry in patch['create']}
    path = work / 'data/entity-registry.js'
    registry = json.loads(path.read_text().strip().removeprefix('export default ').removesuffix(';'))
    target = registry['placeProfiles']
    require(set(profiles) <= new_ids and not set(profiles) & set(target),
            'Profiles may only be set for new places')
    require(all(isinstance(value, str) and value in target.values() for value in profiles.values()),
            'Unknown existing place profile')
    target.update(profiles)
    path.write_text('export default ' + json.dumps(registry, ensure_ascii=False, separators=(',', ':')) + ';\n')


def prepare(bundle_path, output):
    raw = bundle_path.read_bytes()
    bundle = json.loads(raw)
    require(isinstance(bundle, dict) and {'version', 'patch'} <= set(bundle) <= {'version', 'patch', 'profiles'}
            and type(bundle['version']) is int and bundle['version'] == 1, 'Expected content bundle version 1')
    patch = bundle['patch']
    require(isinstance(patch, dict), 'Expected an importer patch')
    base = run(ROOT, 'git', 'rev-parse', 'HEAD').decode().strip()
    require(patch.get('base') == base, f'Stale package base: check out and reconcile with {base}')
    require(not output.exists() and not output.is_relative_to(ROOT), 'Output must be new and outside the checkout')
    with tempfile.TemporaryDirectory(prefix='hoper-content-') as tmp:
        work, payload = Path(tmp) / 'work', Path(tmp) / 'patch.json'
        payload.write_text(json.dumps(patch, ensure_ascii=False))
        run(ROOT, 'git', 'worktree', 'add', '--detach', str(work), base)
        try:
            preflight = subprocess.run(['node', 'scripts/check-research-patch.mjs', str(payload)], cwd=work,
                                       text=True, stdout=subprocess.PIPE)
            require(preflight.returncode == 0, f'Preflight failed: {preflight.stdout.strip()}')
            result = json.loads(preflight.stdout)
            configure_profiles(work, patch, bundle.get('profiles', {}))
            preview = run(work, 'python', 'scripts/apply-release.py', str(payload))
            run(work, 'python', 'scripts/apply-release.py', str(payload), '--write')
            repeat = run(work, 'python', 'scripts/apply-release.py', str(payload))
            require(repeat.decode().rstrip().endswith('Preview: 0 file(s).'), 'Repeated import changed the result')
            run(work, 'git', 'add', '-A')
            files = inventory(work)
            run(work, 'node', 'scripts/build-place-cards.mjs')
            run(work, 'git', 'diff', '--exit-code')
            require(not run(work, 'git', 'ls-files', '--others', '--exclude-standard'), 'Generation created extra files')
            graph = run(work, 'node', 'scripts/check-entity-core.mjs').decode().strip()
            site = run(work, 'python', 'scripts/check-site.py').decode().strip()
            delta = run(work, 'git', 'diff', '--cached', '--binary', '--full-index', '--no-ext-diff')
            # Prove the handoff can be re-applied from the exact base with the same bytes.
            if delta:
                delta_file = Path(tmp) / 'release.patch'
                delta_file.write_bytes(delta)
                run(work, 'git', '-c', 'core.whitespace=cr-at-eol', 'apply', '--reverse', '--index', str(delta_file))
                run(work, 'git', 'diff', '--exit-code', base)
                run(work, 'git', '-c', 'core.whitespace=cr-at-eol', 'apply', '--index', str(delta_file))
                require(files == inventory(work), 'Re-applied release bytes differ')
        finally:
            run(ROOT, 'git', 'worktree', 'remove', '--force', str(work))
    report = {
        'version': 1, 'base': base, 'input_sha256': digest(raw), 'patch_sha256': digest(delta),
        'files': files, 'preflight': result['counts'], 'preview': preview.decode().splitlines()[-1],
        'repeat': '0 files', 'graph': graph, 'site': site,
    }
    output.mkdir()
    try:
        (output / 'release.patch').write_bytes(delta)
        (output / 'manifest.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    except OSError:
        for path in output.iterdir():
            path.unlink()
        output.rmdir()
        raise
    print(json.dumps(report, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    try:
        prepare(args.bundle.resolve(), args.output.resolve())
    except subprocess.CalledProcessError as error:
        if error.output:
            print(error.output.decode(errors='replace'))
        parser.exit(1, f'{error}\n')
    except (ValueError, OSError) as error:
        parser.exit(1, f'{error}\n')
