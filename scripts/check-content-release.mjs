import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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
  console.log('Content release: version/base guards, no-op handoff and generated compact catalogue passed.');
} finally {
  await rm(temp, { recursive: true, force: true });
}
