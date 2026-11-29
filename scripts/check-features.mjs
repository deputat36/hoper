import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import catalog from '../data/catalog.js';
import dataset from '../data/place-features.js';
import { featureState, matchesFeatures, availableFeatures, validateFeatures } from '../features.js';

const visits = JSON.parse(await readFile(new URL('../data/place-visits.json', import.meta.url), 'utf8'));
const get = id => catalog.places.find(p => p.id === id);
const options = { asOf: '2026-11-29' };
const count = validateFeatures(catalog, visits);
assert(count >= 40);
assert(matchesFeatures(get('kalinino-solnechny'), {pool:true, heated_pool:true}, options));
assert(matchesFeatures(get('hoper-reserve-camping'), {pets_allowed:false, own_tent:true}, options));
assert(!matchesFeatures(get('kalinino-solnechny'), {pets_allowed:false}, options));
assert.equal(featureState('bsk-iceberg', 'skate_rental', options).state, 'historical');
assert(!matchesFeatures(get('bsk-iceberg'), {skate_rental:true}, options));
assert.equal(featureState('kalinino-solnechny', 'pool', {asOf:'2027-06-01'}).state, 'stale');
assert(!matchesFeatures(get('kalinino-solnechny'), {pool:true}, {asOf:'2026-01-01'}));
assert(availableFeatures(catalog.places.filter(p => p.category === 'stay'), options).some(f => f.key === 'pool' && f.count >= 1));
for (const change of [
  d => d.records['kalinino-solnechny'].pool.value = 'yes',
  d => d.records['kalinino-solnechny'].pool.evidence.text = 'changed',
  d => d.records['kalinino-solnechny'].pool.evidence.checked = '2026-02-30',
  d => d.records['hoper-reserve-camping'].pets_allowed.status = 'verified'
]) {
  const invalid = JSON.parse(JSON.stringify(dataset));
  change(invalid);
  assert.throws(() => validateFeatures(catalog, visits, invalid));
}
for (const [id,key,value] of [["hoper-reserve-hotel","kitchen",true],["hoper-reserve-hotel","pets_allowed",false],["hoper-serebryanka","pets_allowed",false],["hoper-kutikha","pets_allowed",false],["bsk-stay-russia","parking",true],["bsk-stay-russia","free_parking",true],["povorino-stay","parking",true],["povorino-stay","free_parking",true],["hoper-legends-trail","distance_km",5],["hoper-ecosystems-tour","distance_km",50],["hoper-russian-desman-trail","distance_km",0.78],["lomovskoy-eco-trail","distance_km",5],["lomovskoy-eco-trail","guided_tours",true],["tambov-ivanovka-rachmaninov","guided_tours",true],["balashov-dyakov-house","guided_tours",true],["novohopersk-museum","guided_tours",true],["tambov-olshanka-museum","guided_tours",true]]) {
  const record=featureState(id,key,options);
  assert.equal(record.state,'reported',id+'/'+key);
  assert.equal(record.value,value,id+'/'+key);
}
assert(!matchesFeatures(get('hoper-reserve-hotel'),{pets_allowed:true},options));
assert(!matchesFeatures(get('povorino-stay'),{shower:true},options));
console.log('Feature core: ' + count + ' records, typed values, source snapshots, historical and stale exclusion.');
