import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = (cwd, command, args) => execFileSync(command, args, { cwd, encoding: 'utf8' });
const head = run(root, 'git', ['rev-parse', 'HEAD']).trim();
const temp = await mkdtemp(join(tmpdir(), 'hoper-address-'));
const work = join(temp, 'checkout');
const input = join(temp, 'address.json');
const modules = path => readFile(join(work, path), 'utf8')
  .then(text => JSON.parse(text.slice(text.indexOf('export default ') + 15).trim().replace(/;$/, '')));
const command = ['scripts/apply-release.py', input];
let added = false;
try {
  run(root, 'git', ['worktree', 'add', '--detach', work, head]);
  added = true;
  for (const script of ['apply-release.py', 'check-research-patch.mjs']) {
    const path = 'scripts/' + script;
    await writeFile(join(work, path), await readFile(join(root, path)));
  }
  const baseline = await modules('data/catalog.js');
  const place = baseline.places.find(item => item.id === 'bsk-volkonsky-lamp');
  const card = place.path.slice(1) + 'index.html';
  const routePages = baseline.routes.filter(route => route.stops.includes(place.id)).map(route => route.path);
  const source = 'address-regression-fixture';
  const address = {
    previous: place.address,
    value: 'ул. Тестовая, 999',
    source,
    reviewed_pages: [place.path, ...routePages],
  };
  const update = { id: place.id, address, facts: { location: { text: 'Тестовый адрес учреждения.', source } } };
  const patch = {
    base: head,
    sources: { [source]: { url: 'https://example.org/address', label: 'Тестовый источник', checked: '2026-01-01' } },
    create: [],
    update: [update],
  };
  const writePatch = value => writeFile(input, JSON.stringify(value));
  const reject = async (value, message) => {
    await writePatch(value);
    const before = run(work, 'git', ['diff']);
    const result = spawnSync('python', [...command, '--write'], { cwd: work, encoding: 'utf8' });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, message);
    assert.equal(run(work, 'git', ['diff']), before);
  };
  await reject({ ...patch, base: '0'.repeat(40) }, /reconcile the address patch/);
  await reject({ ...patch, update: [{ ...update, address: { ...address, previous: 'Другой адрес' } }] }, /conflicting address/);
  await reject({ ...patch, update: [{ ...update, address: { ...address, source: 'other' } }] }, /location fact with the same source/);
  await reject({ ...patch, update: [{ ...update, address: { ...address, reviewed_pages: [] } }] }, /review card metadata and route stop labels/);
  await reject({ ...patch, update: [{ ...update, id: 'missing-place' }] }, /Unknown or invalid ID/);
  const routePath = join(work, routePages[0].slice(1), 'index.html');
  const routeHtml = await readFile(routePath, 'utf8');
  await writeFile(routePath, routeHtml.replace('</main>', `<p>${address.previous}</p></main>`));
  await reject(patch, /previous address still appears/);
  await writeFile(routePath, routeHtml);

  await writePatch(patch);
  assert(JSON.parse(run(work, 'node', ['scripts/check-research-patch.mjs', input])).ok);
  const before = run(work, 'git', ['diff']);
  const preview = run(work, 'python', command).trim().split('\n');
  assert.match(preview.at(-1), /Preview: [1-9]\d* file\(s\)/);
  assert.equal(run(work, 'git', ['diff']), before);
  assert.match(run(work, 'python', [...command, '--write']), /Applied: [1-9]\d* file\(s\)/);
  const newCatalog = await modules('data/catalog.js');
  place.address = address.value;
  assert.deepEqual(newCatalog, baseline, 'Address import changed other catalogue fields or routes');
  run(work, 'python', ['-c', [
    'import csv, sys',
    'with open("data/places.csv", encoding="utf-8-sig", newline="") as stream:',
    '    row = next(row for row in csv.DictReader(stream, delimiter=";") if row["ID"] == sys.argv[1])',
    '    assert row["Адрес"] == sys.argv[2] and sys.argv[3] in row["Источники"]',
  ].join('\n'), place.id, address.value, patch.sources[source].url]);
  const search = (await modules('data/search-index.js')).find(item => item.id === 'place-' + place.id);
  assert(search.keywords.includes(address.value) && !search.keywords.includes(address.previous));
  const files = run(work, 'git', ['diff', '--name-only']).trim().split('\n');
  for (const path of ['data/catalog.js', 'data/places.csv', 'data/place-sources.js', 'data/place-visits.json',
                      'data/search-index.js', 'search-portal-page.js', 'poisk/index.html', card]) {
    assert(files.includes(path), path);
  }
  assert(!files.some(path => path.startsWith('marshruty/')), 'Address import rewrote route prose');
  run(work, 'node', ['scripts/check-place-structured-data.mjs']);
  run(work, 'node', ['scripts/check-search-cache.mjs']);
  assert.match(run(work, 'python', ['scripts/check-site.py']), /0 warnings; 0 errors/);
  assert.match(run(work, 'python', [...command, '--write']), /Applied: 0 file\(s\)\./);
  run(work, 'git', ['restore', '--', ...files.filter(path => !path.startsWith('scripts/'))]);
  assert.deepEqual(run(work, 'git', ['diff']), before);
  console.log('Address release: conflict guards, editorial review, preview, publication outputs and repeat import passed.');
} finally {
  if (added) run(root, 'git', ['worktree', 'remove', '--force', work]);
  await rm(temp, { recursive: true, force: true });
}
