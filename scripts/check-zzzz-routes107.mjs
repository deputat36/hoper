import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import search from '../data/search-index.js';
import {canNavigate} from '../trip.js';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const plan=JSON.parse(await read('docs/release-107-inzhavino-routes.json'));
const index=await read('marshruty/index.html');
const sitemap=await read('sitemap.xml');
const places=new Map(catalog.places.map(p=>[p.id,p]));
assert.equal(plan.routes.length,3);
assert.equal(plan.routes.reduce((n,r)=>n+r.stops.length,0),16);
for(const route of plan.routes){
 const record=catalog.routes.find(r=>r.id===route.id);assert(record);
 assert.equal(record.path,route.path);
 assert.equal(record.sourceStopCount,route.stops.length);
 assert.deepEqual(record.stops,route.ids);
 assert.equal(record.navigationPoints,record.stops.filter(id=>canNavigate(places.get(id))).length);
 const html=await read('marshruty/'+route.id+'/index.html');
 assert(html.includes(route.name)&&html.includes(plan.source));
 assert(html.includes('data-guide-plan="'+route.ids.join(',')+'"'));
 assert(html.includes('/?trip='+route.ids.map(encodeURIComponent).join('%2C')+'#planner'));
 assert(html.includes(route.distance)&&html.includes(route.duration));
 assert(index.includes(route.path));
 assert(sitemap.includes('https://prikhoperye.tosborisoglebsk.ru'+route.path));
 assert(search.some(s=>s.id==='route-'+route.id&&s.path===route.path));
 assert(!html.includes('data-route-line'));
 for(const id of route.ids){
  assert(places.has(id)&&html.includes('/mesta/'+id+'/'),id);
  assert((await read('mesta/'+id+'/index.html')).includes(route.path),id+' missing route backlink');
 }
}
console.log('Release 107: source stop counts, actual planner stops, navigation eligibility, search, sitemap and reciprocal place links verified without writing files.');
