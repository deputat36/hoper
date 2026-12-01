import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import registry from '../data/entity-registry.js';
import search from '../data/search-index.js';
import sources from '../data/place-sources.js';
import {canNavigate,hasMapPoint} from '../trip.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const patch=JSON.parse(await read('docs/release-106-places.json'));
const plan=JSON.parse(await read('docs/release-106-integration.json'));
const visits=JSON.parse(await read('data/place-visits.json'));
const sitemap=await read('sitemap.xml');
const csv=await read('data/places.csv');
const byId=new Map(catalog.places.map(p=>[p.id,p]));
assert.equal(byId.size,catalog.places.length);
assert.equal(patch.create.length,11);
assert.equal(patch.create.reduce((n,e)=>n+Object.keys(e.facts).length,0),34);
assert.equal(Object.keys(patch.sources).length,16);
for(const e of patch.create){
 const p=byId.get(e.id);assert(p,e.id);
 assert.equal(registry.placeProfiles[e.id],plan.profiles[e.id]);
 assert(registry.localities.some(l=>l.areaId===plan.areaId&&l.name===p.locality));
 if(p.precision==='unknown'){assert.equal(p.lat,null);assert.equal(p.lon,null);assert(!hasMapPoint(p)&&!canNavigate(p));}
 assert(sitemap.includes('https://prikhoperye.tosborisoglebsk.ru'+p.path));
 assert(csv.includes(e.id+';'));
 const html=await read('mesta/'+e.id+'/index.html');
 assert(html.includes(p.name));assert(html.includes('id="sources-h"'));
 assert(search.some(x=>x.id==='place-'+e.id&&x.path===p.path));
 for(const field of Object.keys(e.facts)){
  const fact=visits.places[e.id].facts[field];
  assert(fact?.text&&visits.sources[fact.source],e.id+'/'+field);
  assert(sources[e.id].some(x=>x.url===visits.sources[fact.source].url));
  assert(html.includes('evidence-'+fact.source));
 }
}
const lodging=byId.get('tambov-inzhavino-russkaya-derevnya');
assert.equal(lodging.category,'stay');assert.equal(lodging.lodgingType,'base');
assert((await read('mesta/'+lodging.id+'/index.html')).includes('LodgingBusiness'));
for(const e of patch.relations)assert(visits.relations.some(x=>x.from===e.from&&x.to===e.to&&x.type===e.type&&x.source===e.source));
assert.equal(plan.routes.length,4);
for(const c of plan.coordinateCandidates)assert(byId.has(c.id)&&c.status!=='published');
console.log('Release 106: retained cards, current evidence, search, geographic registry and relations validated without modifying the checkout or fixing total catalog size.');
