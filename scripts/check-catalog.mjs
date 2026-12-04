import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import catalog from '../data/catalog.js';
import { buildEntityGraph } from './entity-core.mjs';
import { patchRouteStopAccess } from './route-directory.mjs';
import { validateFeatures } from '../features.js';
import featureData from '../data/place-features.js';
import insightContext from '../data/place-insights-context.js';
import { validateCollections } from '../collections.js';
import publicSources from '../data/place-sources.js';
import { canNavigate, hasMapPoint, routePoints } from '../trip.js';
import { prepareSearch, queryTerms, searchPlaces } from '../search.js';

const siteFile = path => new URL('..' + path, import.meta.url);
const domain = 'https://' + (await readFile(siteFile('/CNAME'), 'utf8')).trim();
const sitemap = await readFile(siteFile('/sitemap.xml'), 'utf8');
const visits = JSON.parse(await readFile(siteFile('/data/place-visits.json'), 'utf8'));
validateFeatures(catalog, visits);
assert.deepEqual(insightContext, Object.fromEntries(catalog.places.filter(p=>Object.hasOwn(featureData.records,p.id)).map(p=>[p.id,{id:p.id,category:p.category,distanceKm:p.distanceKm??null}])));
validateCollections(catalog);
const eventCatalog=JSON.parse(await readFile(siteFile('/data/events.json'),'utf8'));
const entityGraph = buildEntityGraph(catalog, visits, undefined, {eventCatalog});
if (entityGraph.issues.length) console.warn('Entity registry needs updates:', JSON.stringify(entityGraph.issues));
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
assert.equal(urls.length, new Set(urls).size);
const ids = new Set(catalog.places.map(place => place.id));
assert.equal(ids.size, catalog.places.length);
assert.equal(Object.keys(publicSources).length, ids.size);
const categories = new Set(['nature', 'museums', 'history', 'culture', 'leisure', 'stay']);
const accessModes = new Set(['outdoor', 'schedule', 'booking', 'restricted', 'verify']);
assert(!hasMapPoint({ precision: 'unknown', lat: 0, lon: 0 }));
assert(!hasMapPoint({ precision: 'place', lat: 0, lon: 0 }));
assert(!hasMapPoint({ precision: 'place', lat: null, lon: null }));
assert(!canNavigate({ precision: 'locality', lat: 51.36, lon: 42.07 }));
assert(!canNavigate({ precision: 'place', access: 'restricted', nav: true, lat: 51.36, lon: 42.07 }));

const relatedById = new Map(catalog.places.map(place => [place.id, []]));
for (const { from, to, source, type } of visits.relations ?? []) {
  assert(from !== to && ids.has(from) && ids.has(to) && Object.hasOwn(visits.sources, source));
  const sectionName = type === 'relocated_to' ? 'place-visit' : 'place-relations';
  relatedById.get(from).push({ id: to, source, sectionName });
  relatedById.get(to).push({ id: from, source, sectionName: 'place-relations' });
}

for (const place of catalog.places) {
  assert.equal(place.path, '/mesta/' + place.id + '/');
  assert.notEqual(place.region, 'Ярославская область');
  assert(categories.has(place.category) && accessModes.has(place.access), place.id);
  assert(urls.includes(domain + place.path), place.id);
  assert(Array.isArray(publicSources[place.id]), place.id);
  if (place.precision === 'unknown') {
    assert.deepEqual([place.lat, place.lon, place.distanceKm], [null, null, null], place.id);
    assert(!hasMapPoint(place) && !canNavigate(place), place.id);
  }
  const card = await readFile(siteFile(place.path + 'index.html'), 'utf8');
  const canonical = [...card.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map(match => match[1]);
  assert.deepEqual(canonical, [domain + place.path], place.id);
  for (const { id, source, sectionName } of relatedById.get(place.id)) {
    const section = card.split(`<!-- ${sectionName}:start -->`)[1]?.split(`<!-- ${sectionName}:end -->`)[0];
    const target = `href="/mesta/${id}/"`;
    assert(section?.includes(target) && section.includes(`href="#evidence-${source}"`), place.id);
    assert(card.includes(`id="evidence-${source}"`), place.id);
    if (sectionName === 'place-visit') {
      assert(section.includes(`${target}>Открыть действующую площадку</a>`), place.id);
      const relations = card.split('<!-- place-relations:start -->')[1]?.split('<!-- place-relations:end -->')[0];
      assert(!relations?.includes(target), place.id);
    } else {
      assert(section.includes('id="relations-h"'), place.id);
    }
  }
  if (visits.places[place.id]?.action?.kind === 'map') {
    const buttons = card.match(/<div class="guide-actions place-visit-actions">([\s\S]*?)<\/div>/)?.[1];
    assert.equal([...buttons.matchAll(/href="https?:\/\/[^"]+"/g)].length, 1, place.id);
  }
  if (place.precision === 'unknown') {
    const schema = card.match(/<script type="application\/ld\+json">([^<]+)<\/script>/);
    assert(!JSON.parse(schema[1])['@graph'][0].geo, place.id);
    assert(!card.includes('Менее 1 км'), place.id);
  }
  if(place.gallery?.length){
    assert(card.includes('id="place-photo-gallery-h"'),place.id+': gallery missing');
    for(const photo of place.gallery){
      await access(siteFile(photo.src));await access(siteFile(photo.thumb));
      assert(card.includes(photo.thumb),place.id+': gallery image missing');
    }
  }
  if (place.cover) {
    await access(siteFile(place.cover.src));
    await access(siteFile(place.cover.thumb));
  } else {
    assert(card.includes('class="place-photo-request"'),place.id);
    assert(!card.includes('/media/places/'),place.id);
  }
}
for (const route of catalog.routes) {
  assert(route.stops.every(id => ids.has(id)), route.id);
  assert.equal(new Set(route.stops).size, route.stops.length, route.id);
  assert.equal(route.navigationPoints, route.stops.filter(id => canNavigate(catalog.places.find(p=>p.id===id))).length, route.id + ': navigation count');
  const html = await readFile(siteFile(route.path + 'index.html'), 'utf8');
  assert.equal(patchRouteStopAccess(html,route.stops.map(id => catalog.places.find(p => p.id===id))),html,route.id + ': route stop access');
  if (route.id==='pady-estate') {
    const museumStop = html.match(/<li class="guide-list-item"[^]*?<\/li>/g)
      .find(item => item.includes('href="/mesta/pady-volost-museum/"'));
    assert(museumStop?.includes('data-route-stop-access>По предварительной записи</span>'));
  }
  if (route.sourceStopCount !== undefined) {
    assert(Number.isInteger(route.sourceStopCount) && route.sourceStopCount >= route.stops.length && route.published === true, route.id + ': invalid source stop count');
  }
}
assert.equal(routePoints(catalog.places.filter(p => p.precision === 'unknown')).length, 0);
const searchIndex = catalog.places.map(place => prepareSearch(place, ''));
const find = query => searchPlaces(searchIndex, queryTerms(query));
for (const [query, id] of [['Aysberg', 'bsk-iceberg'], ['где покататься на лошадях', 'bsk-equestrian'],
  ['кемпинг на Хопре', 'hoper-reserve-camping'], ['база отдыха с бассейном', 'kalinino-solnechny']]) {
  const { matches, approximate } = find(query);
  assert(!approximate && matches.some(({ place }) => place.id === id), query);
}
assert(find('кемпинг').matches.every(({ place }) => place.lodgingType === 'camping'));
assert(find('Корнаковскго').approximate);
console.log(`Каталог: ${ids.size} мест, ${urls.length} URL sitemap, ${catalog.routes.length} маршрутов.`);
