import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {eligibleLodging, featureState, matchesFeatures, validateFeatures} from '../features.js';
const get=id=>catalog.places.find(p=>p.id===id);
const current={asOf:'2026-12-03'};
const slyudy=get('repnoe-slyudyanochka');
const visits=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url)));
validateFeatures(catalog,visits);
for(const key of ['sauna','gazebo','playground','parking','free_parking']) {
 assert(matchesFeatures(slyudy,{[key]:true},current),key);
}
assert.equal(featureState(slyudy.id,'pool',current).state,'unknown');
assert.deepEqual(catalog.places.filter(p=>matchesFeatures(p,{lodging_available:true},current)).map(p=>p.id).sort(),[
 'chigorak-lepota','repnoe-slyudyanochka'
]);
assert(!matchesFeatures(get('vg-kazachiy-kray'),{lodging_available:true},current));
assert(!matchesFeatures(slyudy,{lodging_available:true},{asOf:'2027-04-15'}));
assert(eligibleLodging(slyudy,current));
assert(!eligibleLodging(slyudy,{asOf:'2027-04-15'}));
assert(eligibleLodging(get('bsk-stay-borisoglebsk'),{asOf:'2027-04-15'}));
assert(!eligibleLodging(get('vg-kazachiy-kray'),current));
assert.equal(slyudy.category,'leisure');
assert(!Object.hasOwn(slyudy,'lodgingType'));
console.log('Leisure conditions: source parity, expiry, lodging facet and winter pool exclusion passed.');
