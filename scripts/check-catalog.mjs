import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import catalog from '../data/catalog.js';
import publicSources from '../data/place-sources.js';
import { canNavigate, hasMapPoint, routePoints } from '../trip.js';

const siteFile = path => new URL('..' + path, import.meta.url);
const domain = 'https://' + (await readFile(siteFile('/CNAME'), 'utf8')).trim();
const sitemap = await readFile(siteFile('/sitemap.xml'), 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
assert.equal(urls.length, new Set(urls).size);
const ids = new Set(catalog.places.map(place => place.id));
assert.equal(ids.size, catalog.places.length);
assert.equal(Object.keys(publicSources).length, ids.size);
assert(!hasMapPoint({ precision: 'unknown', lat: 0, lon: 0 }));
assert(!hasMapPoint({ precision: 'place', lat: null, lon: null }));
assert(!canNavigate({ precision: 'locality', lat: 51.36, lon: 42.07 }));

for (const place of catalog.places) {
  assert.equal(place.path, '/mesta/' + place.id + '/');
  assert.notEqual(place.region, 'Ярославская область');
  assert(urls.includes(domain + place.path), place.id);
  assert(Array.isArray(publicSources[place.id]), place.id);
  if (place.precision === 'unknown') {
    assert.deepEqual([place.lat, place.lon, place.distanceKm], [null, null, null], place.id);
    assert(!hasMapPoint(place) && !canNavigate(place), place.id);
  }
  const card = await readFile(siteFile(place.path + 'index.html'), 'utf8');
  assert(card.includes('<link rel="canonical" href="' + domain + place.path + '">'), place.id);
  if (place.precision === 'unknown') {
    const schema = card.match(/<script type="application\/ld\+json">([^<]+)<\/script>/);
    assert(!JSON.parse(schema[1])['@graph'][0].geo, place.id);
    assert(!card.includes('Менее 1 км'), place.id);
  }
  if (place.cover) {
    await access(siteFile(place.cover.src));
    await access(siteFile(place.cover.thumb));
  } else if (place.visual) {
    await access(siteFile('/media/places/' + place.id + '.webp'));
  }
}
for (const route of catalog.routes) {
  assert(route.stops.every(id => ids.has(id)), route.id);
}
assert.equal(routePoints(catalog.places.filter(p => p.precision === 'unknown')).length, 0);
console.log(`Каталог: ${ids.size} мест, ${urls.length} URL sitemap, ${catalog.routes.length} маршрутов.`);
