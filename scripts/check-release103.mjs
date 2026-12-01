import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import search from '../data/search-index.js';
import sourceIndex from '../data/place-sources.js';
import registry from '../data/entity-registry.js';
const json=async path=>JSON.parse(await readFile(new URL('../'+path,import.meta.url),'utf8'));
const visits=await json('data/place-visits.json');
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const byId=new Map(catalog.places.map(p=>[p.id,p]));
const created=['tambov-vyazovoe-park','tambov-vyazovoe-predtechensky-well','tambov-rzhaksa-skazka','tambov-rzhaksa-bolshaya-nikolsky-church'];
const updated=['tambov-vyazovoe-savala-waterfall','tambov-vyazovoe-simkina-gora','tambov-vyazovoe-john-baptist','tambov-pitim-michael-church','tambov-nosov-spas-preobrazhenie','tambov-chakino-station-building','tambov-rzhaksa-semenovka-chapel'];
for(const id of [...created,...updated]){
 const p=byId.get(id),record=visits.places[id];
 assert(p,'Missing catalog place '+id);assert(record?.facts&&Object.keys(record.facts).length,'Missing structured facts '+id);
 for(const [field,fact] of Object.entries(record.facts)){
  assert(fact.text?.trim(),id+' missing fact text '+field);
  assert(visits.sources[fact.source],id+' missing source metadata '+field);
  assert(sourceIndex[id]?.some(s=>s.url===visits.sources[fact.source].url),id+' missing public source link '+field);
 }
 const html=await read('mesta/'+id+'/index.html');
 assert(html.includes('<link rel="canonical" href="https://prikhoperye.tosborisoglebsk.ru/mesta/'+id+'/">'));
 assert(html.includes('id="sources-h"'));
 assert(html.includes(p.name));
}
assert.equal(created.length,4);
assert.equal(Object.keys(visits.sources).filter(id=>id.startsWith('release103-')).length,10);
const church=byId.get('tambov-rzhaksa-bolshaya-nikolsky-church');
assert.equal(church.lat,52.118987);assert.equal(church.lon,42.217991);assert.equal(church.precision,'place');assert.equal(church.nav,false);
for(const id of ['tambov-vyazovoe-park','tambov-vyazovoe-predtechensky-well','tambov-rzhaksa-skazka']){
 const p=byId.get(id);assert.equal(p.lat,null);assert.equal(p.lon,null);assert.equal(p.nav,false);assert.equal(p.precision,'unknown');
}
const locality=registry.localities.find(x=>x.name==='с. Большая Ржакса'&&x.areaId==='geo-area-016');
assert(locality,'Missing locality registry for Bolshaya Rzhaksa');
assert.equal(registry.placeProfiles['tambov-vyazovoe-park'],'park');
assert.equal(registry.placeProfiles['tambov-vyazovoe-predtechensky-well'],'nature');
assert.equal(registry.placeProfiles['tambov-rzhaksa-skazka'],'culture');
assert.equal(registry.placeProfiles['tambov-rzhaksa-bolshaya-nikolsky-church'],'church');
const route=catalog.routes.find(x=>x.id==='vyazovoe-savala');
const stops=['tambov-vyazovoe-park','tambov-vyazovoe-john-baptist','tambov-vyazovoe-savala-waterfall','tambov-vyazovoe-simkina-gora','tambov-vyazovoe-predtechensky-well'];
assert.equal(route.published,true);assert.deepEqual(route.stops,stops);assert.equal(route.navigationPoints,0);
assert.match(route.summary,/пять остановок/i);assert.match(route.visit,/6 км/);assert.match(route.visit,/3 часов/);
const routePage=await read('marshruty/vyazovoe-savala/index.html');
assert.equal((routePage.match(/class="guide-list-item"/g)||[]).length,5);
for(const id of stops)assert(routePage.includes('href="/mesta/'+id+'/"'),'Route page missing '+id);
assert(routePage.includes('data-guide-plan="'+stops.join(',')+'"'));
assert(routePage.includes('Официальное описание маршрута Жердевского округа'));
assert(routePage.includes('не предлагает навигационный трек'));
const routeDirectory=await read('marshruty/index.html');
assert(routeDirectory.includes('5 остановок · точки для навигатора уточняются'));
const pitim=visits.places['tambov-pitim-michael-church'].facts.period.text;
assert(pitim.includes('1889')&&pitim.includes('1898')&&pitim.includes('расхождение'));
const nik=visits.places[church.id].facts.period.text;
assert(nik.includes('1889')&&nik.includes('1911')&&nik.includes('1899–1911'));
assert(visits.places['tambov-rzhaksa-semenovka-chapel'].facts.heritage.text.includes('1904'));
assert(visits.places['tambov-rzhaksa-skazka'].facts.booking.text.includes('марте 2022'));
assert(visits.places['tambov-vyazovoe-predtechensky-well'].facts.terrain.text.includes('2007'));
const sitemap=await read('sitemap.xml');
for(const id of created)assert(sitemap.includes('https://prikhoperye.tosborisoglebsk.ru/mesta/'+id+'/'));
const directory=await read('mesta/index.html');
for(const id of created)assert(directory.includes('href="/mesta/'+id+'/"'));
const csv=await read('data/places.csv');
const csvRow=csv.split('\n').find(line=>line.startsWith(church.id+';'));
assert(csvRow?.includes(';52.118987;42.217991;Объект;'));
for(const [id,kind] of created.map(id=>[id,'place'])){
 const entry=search.find(x=>x.id==='place-'+id);assert(entry&&entry.kind===kind&&entry.path==='/mesta/'+id+'/');
}
const facts=[...created,...updated].reduce((n,id)=>n+Object.keys(visits.places[id].facts).length,0);
assert.equal(facts,26);
console.log('Release 103: 4 new places, 7 expanded cards, 26 sourced facts, 10 sources, 5-stop route, locality registry and sitemap validated.');
