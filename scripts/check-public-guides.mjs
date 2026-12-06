import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import catalog from '../data/catalog.js';
import { trailEntries, patchTrailSection } from './route-directory.mjs';
import { resolvePlaceProfileKey } from './place-types.mjs';
import data from '../data/public-place-context.js';
import features from '../data/place-features.js';
import { publicCollection } from '../collection-content.js';
import { featureState } from '../features.js';
import { queryTerms, prepareSearch, searchPlaces } from '../search.js';
import { factDependencies } from '../editor-core.js';
import { snapshotDate } from './place-insights-page.mjs';
import { canNavigate } from '../trip.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const asOf = snapshotDate(JSON.parse(await read('data/place-visits.json')).sources);
const expected = catalog.places.filter(place => place.category === 'stay' || Object.hasOwn(features.records, place.id));
assert.deepEqual(data.places.map(place => place.id), expected.map(place => place.id));
assert(data.places.length < catalog.places.length / 2);

for (const id of ['pool', 'bath', 'guided', 'parking', 'food']) {
  const page = await read('podborki/' + id + '/index.html');
  const subset = publicCollection(data.places, id, { asOf });
  const full = publicCollection(catalog.places, id, { asOf });
  assert.deepEqual(subset.entries.map(place => place.id), full.entries.map(place => place.id), id);
  assert(page.includes('Редакционный снимок') && page.includes(subset.html), id);
  assert(page.includes('<time datetime="' + asOf + '">'), id);
  assert(page.includes('"@type":"BreadcrumbList"') && page.includes('"@type":"ItemList"'), id);
  assert.equal(publicCollection(data.places, id, { asOf: '2030-01-01' }).entries.length, 0, id);
}

const routes = await read('marshruty/index.html');
assert.equal((routes.match(/class="route-card"/g) ?? []).length, catalog.routes.length);
const trails = trailEntries(catalog, resolvePlaceProfileKey);
assert.equal((routes.match(/class="route-card trail-card"/g) ?? []).length, trails.length);
assert.equal(patchTrailSection(routes, trails), routes, 'Trail section must be reproducible');
for (const trail of trails) {
  assert.equal((routes.match(new RegExp('href="' + trail.path + '"', 'g')) ?? []).length, 1, trail.id);
  assert((await read(trail.path.slice(1) + 'index.html')).includes('href="/marshruty/#route-trails-h"'), trail.id);
}
const routeSchema = JSON.parse(routes.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
const routeItems = routeSchema['@graph'].find(node => node['@type'] === 'ItemList').itemListElement;
assert.equal(routeItems.length, catalog.routes.length + trails.length);
assert.equal(new Set(routeItems.map(item => item.url)).size, routeItems.length);
for (const route of catalog.routes) {
  assert(routes.includes('href="' + route.path + '"'), route.id);
  assert((await read(route.path.slice(1) + 'index.html')).includes('href="/marshruty/"'), route.id);

  const detail=await read(route.path.slice(1)+'index.html');
  assert.equal((detail.match(/id="route-preparation-h"/g)??[]).length,1,route.id);
  assert(detail.includes('href="#route-preparation-h"')&&detail.includes('href="#stops-h"'),route.id);
  assert(detail.includes('<p class="route-experience-status">'+(route.published===true?'Опубликованный маршрут':'План поездки · условия уточняются')+'</p>'),route.id);
  const stops=detail.match(/<section class="guide-section" aria-labelledby="stops-h">[\s\S]*?<\/section>/)?.[0];
  assert(stops,route.id);
  for(const [item] of stops.matchAll(/<li class="guide-list-item"[\s\S]*?<\/li>/g)){
   const path=item.match(/<h3><a href="([^"]+)"/)?.[1];
   const place=catalog.places.find(p=>p.path===path&&route.stops.includes(p.id));
   const cover=place?.cover;
   const photo=item.match(/<!-- route-stop-photo:start -->[\s\S]*?<!-- route-stop-photo:end -->/)?.[0];
   if(cover?.thumb&&cover.source&&cover.licenseUrl&&cover.author){
    assert(photo?.includes(cover.thumb),route.id+': '+place.id);
   }else assert(!photo,route.id+': unexpected photo');
  }

}
assert.equal((await read('index.html')).match(/class="route-card"/g).length, 3);
assert(!(await read('sitemap.xml')).includes('/sravnenie/'));
assert((await read('sravnenie/index.html')).includes('content="noindex,follow"'));
assert((await read('podborki/index.html')).includes('href="/temy/nochleg/"'));
// The curated transit guide must offer practical decisions as well as a list of sights.
const transitGuide = await read('podborki/borisoglebsk-po-puti/index.html');
for(const id of ['transit-time-h','transit-places-h','transit-practical-h']){
  assert(transitGuide.includes('aria-labelledby="'+id+'"'));
  assert(transitGuide.includes('id="'+id+'"'));
}
for(const path of ['/podborki/parking/','/podborki/food/','/temy/nochleg/','/afisha/','/podborki/borisoglebsk-s-detmi/','/marshruty/borisoglebsk-center/','/goroda/borisoglebsk/']){
  assert(transitGuide.includes('href="'+path+'"'), 'Transit guide missing '+path);
  assert((await read(path.slice(1)+'index.html')).includes('<h1'),path);
}
assert.equal((transitGuide.match(/<h1>/g)??[]).length,1);
const lodgingGuide = await read('temy/nochleg/index.html');
for (const type of Object.keys(catalog.lodgingTypes)) {
  assert(lodgingGuide.includes('href="#stay-' + type + '"'));
  assert(lodgingGuide.includes('id="stay-' + type + '"'));
}
const catalogueLodging = new Map(catalog.places.filter(place => place.category === 'stay').map(place => [place.id, place]));
for (const place of data.places.filter(place => place.category === 'stay')) {
  assert.equal(place.navigable, canNavigate(catalogueLodging.get(place.id)), place.id);
  assert(!Object.hasOwn(place, 'lat') && !Object.hasOwn(place, 'lon'), place.id);
  assert((await read(place.path.slice(1) + 'index.html')).includes('href="/sravnenie/?add=' + place.id + '"'), place.id);
}

assert.equal(featureState('kalinino-solnechny', 'pool', { asOf }).condition, 'Условия доступа зависят от тарифа.');
assert.equal(featureState('hoper-reserve-camping', 'pets_allowed', { asOf }).value, false);
assert.equal(featureState('kalinino-solnechny', 'pets_allowed', { asOf }).state, 'unknown');
assert.equal(featureState('kalinino-solnechny', 'pool', { asOf: '2030-01-01' }).state, 'stale');
assert.deepEqual(factDependencies('kalinino-solnechny', 'facilities'), ['Бассейн', 'Подогреваемый бассейн']);
assert.deepEqual(queryTerms('Куда пойти с детьми в Борисоглебске'), ['дет', 'борисоглебск']);
assert.deepEqual(queryTerms('Что посмотреть в Борисоглебске за один день'), ['борисоглебск']);
assert.deepEqual(queryTerms('Где погулять в Борисоглебске'), ['прогул', 'борисоглебск']);
const prepared = catalog.places.map(place => prepareSearch(place, ''));
const family = searchPlaces(prepared, queryTerms('Куда пойти с детьми в Борисоглебске')).matches;
assert(family.length > 1);
assert(family.some(entry=>entry.place.id==='bsk-crafts'),'Family visit intent should find House of Crafts');
const unrelated = prepareSearch({name:'Дом',locality:'Борисоглебск',intro:'Семейная коллекция предметов'},'История');
assert.equal(searchPlaces([unrelated],queryTerms('с детьми')).matches.length,0);
console.log('Public guides: compact data parity, dated snapshots, route links, comparison states and natural-language queries.');
