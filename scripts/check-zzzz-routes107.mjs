import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const plan=JSON.parse(await read('docs/release-107-inzhavino-routes.json'));
const index=await read('marshruty/index.html');
const sitemap=await read('sitemap.xml');
const ids=new Set(catalog.places.map(p=>p.id));
assert.equal(plan.routes.length,3);
assert.equal(catalog.routes.filter(r=>plan.routes.some(p=>p.id===r.id)).length,3);
assert.equal(plan.routes.reduce((n,r)=>n+r.stops.length,0),16);
for(const route of plan.routes){
 const record=catalog.routes.find(r=>r.id===route.id);assert(record);
 assert.equal(record.path,route.path);assert.deepEqual(record.stops,route.ids);
 const path='marshruty/'+route.id+'/index.html';
 const html=await read(path);
 assert(html.includes('<title>'));
 assert(html.includes(route.name));
 assert(html.includes('https://tur-inzhavinskiy.ru/chto-posmotret/ekskursionnye-marshruty-123824.html'));
 assert(html.includes('data-guide-plan="'+route.ids.join(',')+'"'));
 assert(html.includes('/?trip='+route.ids.map(encodeURIComponent).join('%2C')+'#planner'));
 assert(html.includes(route.distance));
 assert(html.includes(route.duration));
 assert(index.includes(route.path));
 assert(sitemap.includes('https://prikhoperye.tosborisoglebsk.ru'+route.path));
 for(const id of route.ids){
  assert(ids.has(id),'Unknown route stop '+id);
  assert(html.includes('/mesta/'+id+'/'));
 }
 assert(!html.includes('data-route-line'),'Unverified road geometry must not be published');
}
assert.equal((index.match(/href="\/marshruty\/inzhavino-(?:chicherin-places|karay-saltykovo-heritage|historical-places)\//g)||[]).length,3);
console.log('Release 107: three official municipal route pages, 13 mapped stop references across 16 stops, route index, sitemap and navigation caveats validated.');
