import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import index,{navigationReferences} from '../data/navigation-index.js';
import {navigationRows,pointKinds} from './navigation-core.mjs';
import {patchNavigationPoints,serializeNavigationIndex} from './navigation-pages.mjs';
import {canNavigate,routePoints} from '../trip.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const data=JSON.parse(await read('data/navigation-points.json')),visits=JSON.parse(await read('data/place-visits.json')),rows=navigationRows(data,catalog,visits);
assert.equal(new Set(rows.map(p=>p.id)).size,rows.length);
assert.equal(await read('data/navigation-index.js'),serializeNavigationIndex(rows));
assert.equal(rows.filter(p=>p.coordinates.type==='published_dms').length,3);
assert.equal(rows.filter(p=>p.addressUrl).length,1);
for(const p of rows){
 assert.equal(p.routable,false);
 if(p.coordinates.type==='none')assert(p.lat===null&&p.lon===null&&!p.addressUrl);
 if(p.access==='restricted')assert(!p.addressUrl);
 for(const id of p.placeIds){
  const page=await read('mesta/'+id+'/index.html');
  assert(page.includes('id="'+p.id+'"'));
  assert(page.includes('href="#navigation-points-h"'));
  assert.equal(patchNavigationPoints(page,id,rows),page);
  assert(page.includes(p.source.url));
  assert(index.includes(id));
  assert.deepEqual(navigationReferences[id].find(ref=>ref.id===p.id),{id:p.id,name:p.name,kind:pointKinds[p.kind]});
 }
}
const bike=catalog.places.find(p=>p.id==='tour-de-hoper');
assert.equal(canNavigate(bike),false);
assert.equal(routePoints([bike]).length,0);
const water=rows.filter(p=>p.placeIds.includes('hoper-kayak-route')&&p.kind==='overnight');
assert.equal(water.length,3);
assert(water.every(p=>p.lat>51&&p.lat<52&&p.lon>41&&p.lon<42));
assert(Math.abs(water[0].lat-(51+17/60+4.15/3600))<1e-8);
assert(Math.abs(water[0].lon-(41+51/60+30.39/3600))<1e-8);
for(const mutate of [p=>p.placeIds=['unknown'],p=>p.coordinates={type:'published_dms',lat:'51°99′00″',lon:'41°51′30,39″'},p=>p.evidence.field='missing',p=>p.id=data.points[1].id,p=>p.coordinates={type:'none'},p=>p.access='open']){
 const broken=structuredClone(data);mutate(broken.points[0]);assert.throws(()=>navigationRows(broken,catalog,visits),/Navigation:/);
}
const bad=structuredClone(data);bad.points.find(p=>p.coordinates.type==='published_dms').coordinates.lat='51°17′05,15″';assert.throws(()=>navigationRows(bad,catalog,visits),/Navigation:/);
const page=await read('mesta/tour-de-hoper/index.html');
assert(!patchNavigationPoints(page,'tour-de-hoper',[]).includes('id="navigation-points-h"'));
console.log('Navigation points: '+rows.length+' references, '+index.length+' linked cards; coordinate evidence, restricted access, stable generation and unchanged road routing passed.');
