import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import registry from '../data/entity-registry.js';
import search from '../data/search-index.js';
import sources from '../data/place-sources.js';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const json=async path=>JSON.parse(await read(path));
const patch=await json('docs/release-104-places.json');
const plan=await json('docs/release-104-integration.json');
const visits=await json('data/place-visits.json');
const byId=new Map(catalog.places.map(p=>[p.id,p]));
const sitemap=await read('sitemap.xml');
assert.equal(patch.create.length,6);
assert.equal(patch.update.length,2);
assert.equal(byId.size,catalog.places.length);
for(const e of [...patch.create,...patch.update]){
 const p=byId.get(e.id);assert(p,e.id);
 const html=await read('mesta/'+e.id+'/index.html');
 assert(html.includes(p.name));assert(html.includes('id="sources-h"'));
 assert(search.some(s=>s.id==='place-'+e.id&&s.path===p.path));
 for(const [k,f] of Object.entries(e.facts)){
  assert.deepEqual(visits.places[e.id].facts[k],f);
  assert(sources[e.id].some(s=>s.url===visits.sources[f.source].url));
 }
 if(e.place){
  assert.equal(registry.placeProfiles[e.id],plan.registry.profiles[e.id]);
  assert(registry.localities.some(l=>l.areaId===plan.registry.areaId&&l.name===p.locality));
  assert.equal(p.nav,false);assert.equal(p.precision,'unknown');assert.equal(p.lat,null);assert.equal(p.lon,null);
  assert(sitemap.includes('https://prikhoperye.tosborisoglebsk.ru'+p.path));
 }
}
assert.equal(catalog.places.filter(p=>p.area==='Токарёвский муниципальный округ'&&p.category==='museums').length,1);
console.log('Release 104: six new places, two enriched cards, profile, source, search, sitemap and coordinate checks passed.');
