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
assert.equal(JSON.stringify(visits),before);
console.log('Relations: vocabulary, inverse labels, duplicate and cycle protection, source conflicts, patch format.');
