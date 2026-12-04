import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import original from '../data/catalog.js';
import compact from '../data/catalog-compact.js';
import {serializePackedCatalog} from './catalog-compact.mjs';
import {prepareSearch,queryTerms,searchPlaces,nameRelevance} from '../search.js';
assert.deepEqual(compact,original,'Transport must preserve every value and property');
const read=name=>readFileSync(new URL('../data/'+name,import.meta.url));
const a=read('catalog.js'),b=read('catalog-compact.js');
assert.equal(b.toString(),serializePackedCatalog(original),'Compact catalogue is stale');
assert.ok(b.length<a.length,'Compact transport must reduce uncompressed size');
const labels={nature:'Природа',museums:'Музеи',history:'История',culture:'Культура',leisure:'Досуг',stay:'Ночлег'};
const prepare=c=>c.places.map(p=>prepareSearch(p,labels[p.category]));
const full=prepare(original),small=prepare(compact);
assert.deepEqual(small,full,'Search tokens or spelling differ');
for(const q of ['Борисоглебск','Борисоглепск','Хопёрский заповедник','гостиницы Балашова','с детьми','где купаться','кафе','музей аптекаря Вейса','палатка','Тюковка']){
 const terms=queryTerms(q);const result=entries=>{const r=searchPlaces(entries,terms);return {approximate:r.approximate,rows:r.matches.map(x=>[x.place.id,nameRelevance(x,terms)])};};
 assert.deepEqual(result(small),result(full),q);
}
console.log(JSON.stringify({places:compact.places.length,originalBytes:a.length,compactBytes:b.length,originalGzip:gzipSync(a).length,compactGzip:gzipSync(b).length}));
