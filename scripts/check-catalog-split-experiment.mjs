import assert from 'node:assert/strict';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import catalog from '../data/catalog.js';
import {serializePackedCatalog} from './catalog-compact.mjs';
import {prepareSearch} from '../search.js';
// Research only. Do not deploy the split until async query/print/navigation scenarios are proven.
const split=place=>{const light={...place},search={};for(const key of ['aliases','intents','visual',...(place.lead?['intro']:[])])if(Object.hasOwn(light,key)){search[key]=light[key];delete light[key];}return {light,search};};
const projected=catalog.places.map(split);
const light={...catalog,places:projected.map(x=>x.light)};
const supplement=Object.fromEntries(catalog.places.map((p,i)=>[p.id,projected[i].search]));
const restored=light.places.map(p=>({...p,...supplement[p.id]}));
assert.deepEqual(restored,catalog.places);
for(let i=0;i<restored.length;i++){
 const original=catalog.places[i];
 assert.equal(light.places[i].lead||light.places[i].intro,original.lead||original.intro);
 assert.deepEqual(prepareSearch(restored[i],original.category),prepareSearch(original,original.category));
}
const sizes=text=>({raw:Buffer.byteLength(text),gzip:gzipSync(text).length,brotli:brotliCompressSync(text).length});
console.log('Catalogue split experiment '+JSON.stringify({current:sizes(serializePackedCatalog(catalog)),candidateStartup:sizes(serializePackedCatalog(light)),candidateSearchSupplement:sizes(JSON.stringify(supplement)),places:restored.length}));
