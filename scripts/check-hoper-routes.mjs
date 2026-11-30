import assert from 'node:assert/strict';
import catalog from '../data/catalog.js';
import features from '../data/place-features.js';
import { validateFeatures } from '../features.js';
import { readFile } from 'node:fs/promises';

const visits = JSON.parse(await readFile(new URL('../data/place-visits.json', import.meta.url), 'utf8'));
const byId = new Map(catalog.places.map(place => [place.id, place]));
const bike = byId.get('tour-de-hoper');
const kayak = byId.get('hoper-kayak-route');

assert.ok(bike, 'Canonical Tour de Khoper card must exist');
assert.equal(catalog.places.filter(place => /тур де хопёр/i.test(place.name)).length, 1, 'Cycling route must not be duplicated');
assert.equal(bike.path, '/mesta/tour-de-hoper/');
assert.equal(bike.category, 'nature');
assert.equal(bike.access, 'restricted');
assert.equal(bike.nav, false, 'Visitor-centre coordinate must not be offered as route start');
assert.match(bike.locationNote, /не подтверждает|не.*старт/i);
assert.match(bike.visit, /14 лет/);
assert.match(bike.visit, /домашние животные запрещены/i);

const bikeFacts = visits.places[bike.id]?.facts;
for (const key of ['distance','duration','start','terrain','season','age','permit','restrictions','equipment','price','booking','contacts']) {
  assert.ok(bikeFacts?.[key]?.text, 'Missing cycling fact: ' + key);
  assert.ok(visits.sources[bikeFacts[key].source], 'Missing cycling source: ' + key);
}
assert.match(bikeFacts.distance.text, /26 км/);
assert.match(bikeFacts.duration.text, /4 часов/);
assert.match(bikeFacts.start.text, /точная точка старта.*не указана/i);
assert.match(bikeFacts.terrain.text, /грунтов/);
assert.match(bikeFacts.age.text, /14 лет/);
assert.match(bikeFacts.restrictions.text, /домашние животные.*запрещены/i);
assert.match(bikeFacts.price.text, /150 руб/);
assert.ok(visits.places[bike.id].questions.length >= 3);

const kayakFacts = visits.places[kayak.id]?.facts;
for (const key of ['distance','start','season','permit','restrictions','price','equipment','contacts']) {
  assert.ok(kayakFacts?.[key]?.text, 'Missing kayaking fact: ' + key);
  assert.ok(visits.sources[kayakFacts[key].source], 'Missing kayaking source: ' + key);
}
assert.match(kayakFacts.distance.text, /50 км/);
assert.match(kayakFacts.permit.text, /недел/);
assert.match(kayakFacts.restrictions.text, /безмоторные/);
assert.match(kayakFacts.restrictions.text, /Рыбалка.*запрещена/);
assert.match(visits.places[kayak.id].questions.find(q => /ночёвку/.test(q.question)).answer, /Роговая коса/);
assert.match(visits.places[kayak.id].questions.find(q => /ночёвку/.test(q.question)).answer, /51°10′08,30″/);

assert.equal(features.records[bike.id].distance_km.value, 26);
assert.equal(features.records[kayak.id].distance_km.value, 50);
assert.equal(features.records[bike.id].permit_required.value, true);
assert.equal(features.records[kayak.id].permit_required.value, true);
const validated = validateFeatures(catalog, visits);
console.log('Khoper route content: no duplicate cycling card; 26 km bike trail; 50 km kayak route; permit, season, costs, overnight locations, and structured filters validated. Feature evidence records: ' + validated);
