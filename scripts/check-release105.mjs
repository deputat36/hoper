import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import registry from '../data/entity-registry.js';
import search from '../data/search-index.js';
import sources from '../data/place-sources.js';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const json=async path=>JSON.parse(await read(path));
const patch=await json('docs/release-105-places.json');
const plan=await json('docs/release-105-integration.json');
const visits=await json('data/place-visits.json');
const byId=new Map(catalog.places.map(p=>[p.id,p]));
const sitemap=await read('sitemap.xml');
assert.equal(patch.create.length,9);
assert.equal(byId.size,catalog.places.length);
for(const e of patch.create){
 const p=byId.get(e.id);assert(p,e.id);
 const html=await read('mesta/'+e.id+'/index.html');
 assert(html.includes(p.name));assert(html.includes('id="sources-h"'));
 assert(search.some(s=>s.id==='place-'+e.id&&s.path===p.path));
 for(const [k,f] of Object.entries(e.facts)){
  assert.deepEqual(visits.places[e.id].facts[k],f);
  assert(sources[e.id].some(s=>s.url===visits.sources[f.source].url));
 }
 assert.equal(registry.placeProfiles[e.id],plan.profiles[e.id]);
 assert(registry.localities.some(l=>l.areaId===plan.areaId&&l.name===p.locality));
 // Release 105 originally had no coordinates. GEO-OWNER05 verified the museum building,
 // not its entrance; keep navigation prohibited and require its precise sourced point.
 assert.equal(p.nav,false);
 if(e.id==='tambov-inzhavino-museum'){
  assert.equal(p.access,'verify');
  assert.equal(p.precision,'place');
  assert.equal(p.lat,52.316350);
  assert.equal(p.lon,42.495367);
  assert(sources[e.id].some(s=>s.url==='https://autotravel.ru/excite.php/1655/1'&&s.label.includes('GPS')));
 }else{
  assert.equal(p.precision,'unknown');assert.equal(p.lat,null);assert.equal(p.lon,null);
 }
 assert(sitemap.includes('https://prikhoperye.tosborisoglebsk.ru'+p.path));
 if(plan.profiles[e.id]==='trail'){
  assert.equal(p.access,'restricted');
  assert.match(visits.places[e.id].facts.season.text,/2026–2027/);
 }
}
for(const edge of patch.relations)assert(visits.relations.some(x=>x.from===edge.from&&x.to===edge.to&&x.type===edge.type&&x.source===edge.source));
assert.equal(patch.create.reduce((n,e)=>n+Object.keys(e.facts).length,0),32);
console.log('Release 105: nine new places, 32 facts, four relations, seasonal closure and navigation safeguards validated.');
