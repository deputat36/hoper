import assert from 'node:assert/strict';
import catalog from '../data/catalog.js';
import data from '../data/place-features.js';
import { featureKeys, featureRequirements, matchesFeatures } from '../features.js';
import { collectionDefinitions, buildCollections, validateCollections } from '../collections.js';

validateCollections(catalog);
assert.deepEqual(featureKeys('pool, sauna,pool,__proto__,beds','stay'), ['pool','sauna']);
assert.deepEqual(featureKeys('pool','museums'), []);
assert.deepEqual(featureRequirements('sauna,pool'), {pool:true,sauna:true});
assert.throws(() => validateCollections(catalog, [...collectionDefinitions, collectionDefinitions[0]]), /Invalid collection/);
assert.throws(() => validateCollections(catalog, [{...collectionDefinitions[0],feature:'unknown'}]), /Invalid collection features/);

const checked = '2026-11-29';
const rec = (status = 'reported',value = true) => ({status,value,evidence:{checked}});
const fixture = [
  {id:'both',category:'leisure',distanceKm:10},
  {id:'pool-only',category:'leisure',distanceKm:15},
  {id:'historical',category:'leisure',distanceKm:20},
  {id:'negative',category:'leisure',distanceKm:25},
  {id:'far',category:'leisure',distanceKm:101},
  {id:'unknown',category:'leisure',distanceKm:null}
];
const dataset = {...data,records:{
  both:{pool:rec(),hammam:rec()},
  'pool-only':{pool:rec()},
  historical:{pool:rec('historical'),hammam:rec()},
  negative:{pool:rec('reported',false),hammam:rec()},
  far:{pool:rec(),hammam:rec()}
}};
const options = {asOf:checked,dataset};
const built = buildCollections(fixture,options);
assert.deepEqual(built.find(c=>c.id==='spa-pool').ids,['both']);
assert.deepEqual(built.find(c=>c.id==='pool').ids,['both','pool-only']);
assert.equal(buildCollections(fixture,{...options,asOf:'2028-01-01'}).length,0);
assert(!built.some(c=>c.id==='family-play'));
assert(!built.some(c=>c.id==='camp'));

// Each link must yield exactly the same result set under default catalogue bounds.
for (const c of [...built,...buildCollections(catalog.places)]) {
  const isFixture = built.includes(c);
  const places = isFixture ? fixture : catalog.places;
  const opts = isFixture ? options : undefined;
  const params = new URL(c.href,'https://example.test').searchParams;
  const cat = params.get('cat') || 'all';
  const required = featureRequirements(params.get('feature'),cat);
  const expected = places.filter(p=>(cat==='all'||p.category===cat)&&
    (!Number.isFinite(p.distanceKm)||p.distanceKm<=100)&&matchesFeatures(p,required,opts)).map(p=>p.id);
  assert.deepEqual(c.ids,expected,c.id);
  assert.equal(c.count,expected.length,c.id);
}
console.log('Collections: rules, AND semantics, unknown/negative/historical/stale exclusion, radius and URL consistency checked.');
