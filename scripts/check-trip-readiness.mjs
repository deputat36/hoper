import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import dataset from '../data/visit-readiness.js';
import {visitReadiness,evidenceAge,validateRecommendationHolds,safetyHoldWarning} from '../trip-readiness.js';
const source=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
import { buildCollections } from '../collections.js';
import { canNavigate } from '../trip.js';
import {nearbyPlaces} from '../map-location.js';
const byId=new Map(catalog.places.map(p=>[p.id,p]));
for(const [id,rows] of Object.entries(dataset)){
  assert(byId.has(id),id);
  for(const row of rows){
    const original=source.places[id].facts[row.key],s=source.sources[original.source];
    assert.equal(row.text,original.text);assert.equal(row.source,original.source);
    assert.equal(row.url,s.url);assert.equal(row.checked,s.checked);
  }
}
validateRecommendationHolds(catalog,source);
const heldId='novohopersk-krymskaya-gorka';
const held=byId.get(heldId);
assert.throws(()=>validateRecommendationHolds({...catalog,routes:[{id:'sample',stops:[heldId]}]},source),/sample/);
assert.throws(()=>validateRecommendationHolds(catalog,{...source,sources:{}}),/Invalid recommendation hold/);
const changedWarning=structuredClone(source);
changedWarning.places[heldId].facts.facilities.text='Условия посещения уточняются.';
assert.throws(()=>validateRecommendationHolds(catalog,changedWarning),/Invalid recommendation hold evidence: novohopersk-krymskaya-gorka/);
assert.equal(changedWarning.places[heldId].facts.facilities.source,source.places[heldId].facts.facilities.source);
validateRecommendationHolds(catalog,source);
assert.deepEqual(nearbyPlaces({lat:held.lat,lon:held.lon,accuracy:20},[held]),[]);
const page=await readFile(new URL('..'+held.path+'index.html',import.meta.url),'utf8');
assert.match(page, /data-visit-hold>[^<]+не планируйте посещение до проверки/);
assert.match(page, /href="#evidence-nav123-gorka-warning"/);
const check=id=>visitReadiness(byId.get(id),dataset,{asOf:'2026-11-30'});
assert(check(heldId).reasons.includes(safetyHoldWarning));
assert(check(heldId).facts.some(f=>f.safetyHold&&f.source==='nav123-gorka-warning'));
assert(check('varvarino-nature-museum').hasHours);
assert(check('varvarino-nature-museum').facts.some(f=>f.key==='hours'&&f.text.includes('12:00–13:00')));
assert(check('hoper-reserve').reasons.some(r=>r.includes('Особый режим')));
assert(check('hoper-ecosystems-tour').reasons.some(r=>r.includes('запись')));
const museum=byId.get('bsk-museum');
const museumRows=dataset[museum.id]??[];
const museumHours=source.places[museum.id]?.facts?.hours;
assert.equal(check(museum.id).hasHours,Boolean(museumHours));
assert.equal(check(museum.id).reasons.some(r=>r.includes('не указан')),!museumHours);
const withoutMuseumHours={...dataset,[museum.id]:museumRows.filter(r=>r.key!=='hours')};
const unknownHours=visitReadiness(museum,withoutMuseumHours,{asOf:'2026-11-30'});
assert(!unknownHours.hasHours);
assert(unknownHours.reasons.some(r=>r.includes('не указан')));
assert.equal(evidenceAge('2026-01-01','2026-11-30'),'review');
assert.equal(evidenceAge('2026-11-29','2026-11-30'),'recorded');
assert.equal(evidenceAge('2027-01-01','2026-11-30'),'unknown');
assert.equal(evidenceAge('','2026-11-30'),'unknown');
const playgrounds = buildCollections(catalog.places, { asOf: '2026-12-03' })
  .find(collection => collection.id === 'family-play').ids;
for (const id of ['povorino-victory-park', 'povorino-yubileyny-square']) {
  const place = byId.get(id);
  const readiness = visitReadiness(place, dataset, { asOf: '2026-12-03' });
  const warning = readiness.facts.find(fact => fact.key === 'restrictions');
  assert.equal(place.access, 'outdoor');
  assert.equal(place.precision, 'locality');
  assert(!canNavigate(place));
  assert(!playgrounds.includes(id));
  assert.equal(warning.source, 'povorino-playgrounds-inspection-2026');
  assert.match(warning.text, /Устранение нарушений не подтверждено/);
  const card = await readFile(new URL('..' + place.path + 'index.html', import.meta.url), 'utf8');
  const quickFacts = card.split('class="place-key-details place-quick-facts"')[1]?.split('</dl>')[0];
  assert(quickFacts?.includes(warning.text));
  assert(quickFacts.includes(`href="#evidence-${warning.source}"`));
}
console.log('Visit readiness: catalogue IDs, evidence fidelity, unknown hours, booking, restrictions and review dates passed.');
