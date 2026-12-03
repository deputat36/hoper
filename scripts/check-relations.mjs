import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {validateRelations,relationNeighbors} from '../relation-core.js';
import {prepareRelation,buildRelationPatch} from '../relation-editor.js';
const visits=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const before=JSON.stringify(visits),today='2026-11-29',base='8b65dc52da96d7af4273cbc42b8e7501689f4501';
assert.equal(validateRelations(catalog,visits),visits.relations.length);
const orig=visits.relations.find(e=>e.from==='bsk-city-park'&&e.to==='bsk-ferris-wheel'&&e.type==='contains');
assert(orig);
const sourceId=orig.source;
// Isolated fixture, not a verified or publishable historical claim.
const fixture={...visits,relations:[]};
const args={catalog,visits:fixture,from:'bsk-museum',to:'bsk-city-park',type:'historical_connection',sourceId,reviewed:true,today};
const change=prepareRelation(args);
const patch=buildRelationPatch(base,[change],catalog,fixture,today);
assert.equal(patch.relations.length,1);
assert.deepEqual(patch.create,[]);
assert.deepEqual(patch.update,[]);
assert.equal(relationNeighbors(catalog,[orig],orig.from)[0].place.id,orig.to);
assert.equal(relationNeighbors(catalog,[orig],orig.to)[0].place.id,orig.from);
for(const reject of [
()=>prepareRelation({...args,reviewed:false}),
()=>prepareRelation({...args,to:args.from}),
()=>prepareRelation({...args,to:'unknown'}),
()=>prepareRelation({...args,type:'unknown'}),
()=>prepareRelation({...args,visits,from:orig.to,to:orig.from,type:'located_in'}),
()=>prepareRelation({...args,visits,from:orig.to,to:orig.from,type:'contains'}),
()=>prepareRelation({...args,visits,from:orig.from,to:orig.to,type:'contains'}),
()=>prepareRelation({...args,from:args.to,to:args.from,queue:[change]}),
()=>prepareRelation({...args,source:{label:'wrong',url:'https://example.test',checked:today}}),
()=>buildRelationPatch('main',[change],catalog,fixture,today),
()=>validateRelations(catalog,{...visits,relations:[
{from:'bsk-museum',to:'bsk-city-park',type:'contains',source:sourceId},
{from:'bsk-city-park',to:'bsk-ferris-wheel',type:'contains',source:sourceId},
{from:'bsk-museum',to:'bsk-ferris-wheel',type:'located_in',source:sourceId}
]})
])assert.throws(reject);
// Synthetic museum relations: organizational ownership is not containment.
const museumCatalog={places:[
 {id:'museum-a',category:'museums'},{id:'museum-b',category:'culture'},
 {id:'museum-c',category:'museums'},{id:'park',category:'leisure'}
]};
const e=(from,to,type='museum_unit_of')=>({from,to,type,source:sourceId});
const check=relations=>validateRelations(museumCatalog,{sources:visits.sources,relations});
assert.equal(check([e('museum-b','museum-a'),e('museum-c','museum-a')]),2);
assert.equal(check([e('museum-b','museum-a','same_museum')]),1);
assert.equal(relationNeighbors(museumCatalog,[e('museum-b','museum-a')],'museum-b')[0].label,'Основной музей');
assert.equal(relationNeighbors(museumCatalog,[e('museum-b','museum-a')],'museum-a')[0].label,'Музейная площадка');
assert.throws(()=>check([e('museum-b','museum-a'),e('museum-b','museum-c')]),/multiple main museums/);
assert.throws(()=>check([e('museum-b','museum-a'),e('museum-a','museum-c'),e('museum-c','museum-b')]),/museum hierarchy cycle/);
assert.throws(()=>check([e('park','museum-a')]),/cultural places/);
assert.throws(()=>check([e('museum-b','museum-a','same_museum'),e('museum-a','museum-b','same_museum')]),/duplicate/);
const historical='vg-tepikinskaya-museum',current='vg-levykinsky-gorodok';
const relocation=visits.relations.find(edge=>edge.type==='relocated_to'&&edge.from===historical);
assert.equal(relocation.to,current);
assert.equal(relationNeighbors(catalog,[relocation],current)[0].label,'Прежняя площадка музея');
assert.equal(catalog.places.find(p=>p.id===historical).nav,false);
assert(!catalog.routes.some(route=>route.stops.includes(historical)));
assert.throws(()=>check([e('museum-b','museum-a','relocated_to')]),/non-navigable former site/);
assert.equal(JSON.stringify(visits),before);
console.log('Relations: vocabulary, inverse labels, duplicate and cycle protection, source conflicts, patch format.');
