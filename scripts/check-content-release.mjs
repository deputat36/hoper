import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const temp = await mkdtemp(join(tmpdir(), 'hoper-content-check-'));
const input = join(temp, 'bundle.json');
const out = join(temp, 'out');
const base = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const main = 'scripts/prepare-content-release.py';
const invoke = async bundle => {
  await writeFile(input, JSON.stringify(bundle));
  return spawnSync('python', [main, input, out], { cwd: root, encoding: 'utf8' });
};
try {
  const patch = { base, sources: {}, create: [], update: [] };
  for (const [bundle, message] of [
    [{ version: 2, patch }, /content bundle version 1/],
    [{ version: 1, patch: { ...patch, base: '0'.repeat(40) } }, /Stale package base/],
    [{ version: 1, patch: { ...patch, update: [{ id: 'out-of-scope', facts: {} }] } }, /unknown_update/],
  ]) {
    const result = await invoke(bundle);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, message);
    await assert.rejects(readFile(join(out, 'manifest.json')), { code: 'ENOENT' });
  }
  const result = await invoke({ version: 1, patch });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const report = JSON.parse(await readFile(join(out, 'manifest.json'), 'utf8'));
  assert.equal(report.base, base);
  assert.deepEqual(report.files, []);
  assert.equal((await readFile(join(out, 'release.patch'))).length, 0);
  await rm(out, { recursive: true });

  const visits = JSON.parse(await readFile(join(root, 'data/place-visits.json'), 'utf8'));
  const id = 'bsk-station';
  const fact = visits.places[id].facts.format;
  const update = {
    id, facts: { format: fact },
    search_terms: ['тестовая фраза для передачи компактного каталога'],
  };
  const publishable = { ...patch, sources: { [fact.source]: visits.sources[fact.source] }, update: [update] };
  const changed = await invoke({ version: 1, patch: publishable });
  assert.equal(changed.status, 0, changed.stdout + changed.stderr);
  const changes = JSON.parse(await readFile(join(out, 'manifest.json'), 'utf8'));
  const paths = changes.files.map(file => file.path);
  assert(paths.includes('data/catalog.js') && paths.includes('data/catalog-compact.js'));
  assert.match(await readFile(join(out, 'release.patch'), 'utf8'), /^diff --git a\/data\/catalog-compact\.js b\/data\/catalog-compact\.js$/m);
  await rm(out, { recursive: true });

  const viewpoint = visits.places[id].facts.viewpoint;
  const timeline = await invoke({ version: 1, patch: {
    ...patch,
    sources: { [viewpoint.source]: visits.sources[viewpoint.source] },
    update: [{
      id,
      facts: { viewpoint: { ...viewpoint, text: viewpoint.text + ' Сведения приведены по исторической справке.' } },
      previous_facts: { viewpoint },
    }],
  } });
  assert.equal(timeline.status, 0, timeline.stdout + timeline.stderr);
  const timelineReport = JSON.parse(await readFile(join(out, 'manifest.json'), 'utf8'));
  const timelinePath = 'istoriya/index.html';
  assert(timelineReport.files.some(file => file.path === timelinePath && file.status === 'M'));
  assert.equal(timelineReport.repeat, '0 files');

  const sandbox = join(temp, 'guard');
  await mkdir(join(sandbox, 'istoriya'), { recursive: true });
  const git = (...args) => execFileSync('git', args, { cwd: sandbox, stdio: 'pipe' });
  git('init', '-q');
  const fixture = join(sandbox, timelinePath);
  const start = '<!-- timeline:start -->';
  const end = '<!-- timeline:end -->';
  await writeFile(fixture, `before${start}old${end}after\n`);
  git('add', timelinePath);
  git('-c', 'user.name=Release Test', '-c', 'user.email=release-test@example.com',
    '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Timeline fixture');
  for (const [content, error] of [
    [`edited${start}new${end}after`, /Unexpected edit outside generated timeline/],
    [`before${start}new${end}edited`, /Unexpected edit outside generated timeline/],
    [`before${start}${start}new${end}after`, /Expected exactly one of each timeline marker/],
    [`before${end}new${start}after`, /Invalid timeline marker order/],
  ]) {
    await writeFile(fixture, content + '\n');
    git('add', timelinePath);
    const rejected = spawnSync('python', ['-c',
      'from pathlib import Path; import runpy, sys; runpy.run_path(sys.argv[1])["inventory"](Path(sys.argv[2]))',
      join(root, main), sandbox], { encoding: 'utf8' });
    assert.equal(rejected.status, 1, rejected.stdout + rejected.stderr);
    assert.match(rejected.stderr, error);
  }
  console.log('Content release: version/base guards, no-op handoff, compact catalogue and timeline checks passed.');
} finally {
  await rm(temp, { recursive: true, force: true });
}
