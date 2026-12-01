// Read-only editorial coverage audit. Runs in the existing check-*.mjs CI loop.
// Summary: node scripts/check-editorial-coverage.mjs
// Full review queues: node scripts/check-editorial-coverage.mjs --json
// Source linkage measures structural completeness, not independent fact checking.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import catalog from '../data/catalog.js';
import { canNavigate, hasMapPoint } from '../trip.js';

const collator = new Intl.Collator('ru');
const normalize = value => String(value ?? '').toLocaleLowerCase('ru')
  .replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const sorted = (values, key) => [...values].sort((a,b) => collator.compare(key(a),key(b)));

function summarize(rows) {
  return {
    total: rows.length,
    withSourceFacts: rows.filter(r => r.sourceFactCount > 0).length,
    withCover: rows.filter(r => r.hasCover).length,
    withOfficialLink: rows.filter(r => r.hasOfficialLink).length,
    exactPoint: rows.filter(r => r.mapStatus === 'exact').length,
    localityPoint: rows.filter(r => r.mapStatus === 'locality').length,
    noMapPoint: rows.filter(r => r.mapStatus === 'unknown').length,
    navigable: rows.filter(r => r.navigable).length,
    restricted: rows.filter(r => r.access === 'restricted').length,
    accessUnclear: rows.filter(r => r.access === 'verify').length,
  };
}
function group(rows, keys) {
  const groups = new Map();
  for (const row of rows) {
    const labels = keys.map(k => row[k] || 'Не указано');
    const key = JSON.stringify(labels);
    if (!groups.has(key)) groups.set(key, { labels, rows: [] });
    groups.get(key).rows.push(row);
  }
  return sorted(groups.values(), g => g.labels.join(' / ')).map(g => ({
    ...Object.fromEntries(keys.map((k,i) => [k,g.labels[i]])),
    ...summarize(g.rows),
  }));
}

export function buildEditorialCoverage(catalog, editorial) {
  const sources = editorial.sources ?? {};
  const edits = editorial.places ?? {};
  const rows = sorted(catalog.places.map(place => {
    const facts = Object.entries(edits[place.id]?.facts ?? {});
    const linked = facts.filter(([,f]) => hasText(f?.text) &&
      typeof f.source === 'string' && Object.hasOwn(sources,f.source) && !!sources[f.source]);
    const sourceDates = linked.map(([,f]) => sources[f.source]?.checked)
      .filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    return {
      id: place.id, name: place.name, path: place.path ?? null,
      region: place.region ?? '', area: place.area ?? '', locality: place.locality ?? '',
      category: place.category ?? '', access: place.access ?? null,
      hasCover: !!place.cover, hasOfficialLink: hasText(place.official),
      mapStatus: !hasMapPoint(place) ? 'unknown' : place.precision === 'place' ? 'exact' : 'locality',
      navigable: canNavigate(place),
      factCount: facts.length, sourceFactCount: linked.length,
      unlinkedFactKeys: facts.filter(([key]) => !linked.some(([k]) => k === key)).map(([key]) => key),
      lastLinkedSourceCheck: sourceDates.at(-1) ?? null,
      linkedFactKeys: linked.map(([key]) => key).sort(),
    };
  }), r => r.region + ' / ' + r.area + ' / ' + r.locality + ' / ' + r.name + ' / ' + r.id);
  const names = new Map();
  for (const row of rows) {
    // Same name within the same locality is only a review candidate, not proof of duplication.
    if (!row.region || !row.area || !row.locality || !row.name) continue;
    const key = JSON.stringify([row.region,row.area,row.locality,row.name].map(normalize));
    if (!names.has(key)) names.set(key, []);
    names.get(key).push(row);
  }
  const ids = new Set(rows.map(r => r.id));
  const select = predicate => rows.filter(predicate).map(r => r.id);
  return {
    summary: { ...summarize(rows), routes: (catalog.routes ?? []).length,
      sources: Object.keys(sources).length, editorialRelations: (editorial.relations ?? []).length },
    byRegion: group(rows,['region']),
    byArea: group(rows,['region','area']),
    byLocality: group(rows,['region','area','locality']),
    byCategory: group(rows,['category']),
    queues: {
      noSourceFacts: select(r => r.sourceFactCount === 0),
      unlinkedFacts: select(r => r.unlinkedFactKeys.length > 0),
      noCover: select(r => !r.hasCover),
      missingMapPoint: select(r => r.mapStatus === 'unknown'),
      localityOnly: select(r => r.mapStatus === 'locality'),
      exactButNotNavigable: select(r => r.mapStatus === 'exact' && !r.navigable),
      accessUnclear: select(r => r.access === 'verify'),
      restricted: select(r => r.access === 'restricted'),
      noOfficialLink: select(r => !r.hasOfficialLink),
      sameNameCandidates: [...names.values()].filter(g => g.length > 1).map(g => g.map(r => r.id)),
      orphanEditorialIds: Object.keys(edits).filter(id => !ids.has(id)).sort(),
    },
    rows,
  };
}

function checkTotals(report) {
  const s = report.summary;
  assert.equal(report.rows.length,s.total);
  assert.equal(s.exactPoint+s.localityPoint+s.noMapPoint,s.total);
  assert.ok(s.navigable <= s.exactPoint);
  assert.equal(report.queues.noSourceFacts.length+s.withSourceFacts,s.total);
  assert.equal(report.queues.noCover.length+s.withCover,s.total);
  assert.equal(report.queues.noOfficialLink.length+s.withOfficialLink,s.total);
  for (const key of ['byRegion','byArea','byLocality','byCategory']) {
    for (const metric of Object.keys(summarize([]))) {
      assert.equal(report[key].reduce((n,g)=>n+g[metric],0),s[metric],key+' / '+metric);
    }
  }
}

const fixture = { places: [
  { id:'a', name:'Ёлка',region:'Область',area:'Район',locality:'Село',category:'nature',
    access:'outdoor',precision:'place',lat:51,lon:42,cover:{asset:'a'},official:'https://example.org/' },
  { id:'b', name:'Елка',region:'Область',area:'Район',locality:'Село',category:'nature',
    access:'restricted',precision:'place',lat:51,lon:42,nav:false },
  { id:'c', name:'Парк',region:'Область',area:'Район',locality:'Город',category:'leisure',
    access:'verify',precision:'locality',lat:51,lon:42 },
  { id:'d', name:'Дом',category:'history',precision:'unknown' },
], routes:[] };
const test = buildEditorialCoverage(fixture,{sources:{s:{checked:'2026-01-01'}},
  places:{a:{facts:{location:{text:'Описание',source:'s'},bad:{text:'Без источника',source:'missing'}}},
    removed:{facts:{}}},relations:[]});
checkTotals(test);
assert.equal(test.summary.withSourceFacts,1);
assert.equal(test.summary.exactPoint,2);
assert.equal(test.summary.localityPoint,1);
assert.equal(test.summary.noMapPoint,1);
assert.equal(test.summary.navigable,1);
assert.equal(test.queues.sameNameCandidates.length,1);
assert.deepEqual([...test.queues.sameNameCandidates[0]].sort(),['a','b']);
assert.deepEqual(test.queues.unlinkedFacts,['a']);
assert.deepEqual(test.queues.orphanEditorialIds,['removed']);
assert.deepEqual(test.queues.exactButNotNavigable,['b']);
assert.deepEqual(test.queues.accessUnclear,['c']);
assert.deepEqual(test.queues.restricted,['b']);

const editorial = JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const report = buildEditorialCoverage(catalog,editorial);
checkTotals(report);
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report,null,2));
} else {
  console.log('Editorial coverage (linked sources are not independent verification):');
  console.log(JSON.stringify(report.summary));
  console.table(report.byRegion);
  console.log('Review candidates: same-name groups =', report.queues.sameNameCandidates.length,
    '; unlinked fact cards =',report.queues.unlinkedFacts.length,
    '; orphan editorial ids =',report.queues.orphanEditorialIds.length);
}
