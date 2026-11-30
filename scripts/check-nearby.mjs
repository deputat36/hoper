import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {nearbyRecommendations,nearbyLabel,straightDistance,sameLocality} from '../nearby.js';
const visits=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
let cards=0,links=0;
for(const p of catalog.places){
 const exclude=(visits.relations??[]).flatMap(r=>r.from===p.id?[r.to]:r.to===p.id?[r.from]:[]);
 const recs=nearbyRecommendations(p,catalog.places,{exclude});
 const html=await readFile(new URL('..'+p.path+'index.html',import.meta.url),'utf8');
 const section=html.split('<!-- journey-suggestions:start -->')[1]?.split('<!-- journey-suggestions:end -->')[0];
 assert(section!==undefined,p.id);
 assert.equal((section.match(/data-nearby-id=/g)??[]).length,recs.length,p.id);
 if(recs.length)cards++;
 links+=recs.length;
 for(const r of recs){
  assert(r.place.id!==p.id&&!exclude.includes(r.place.id)&&r.place.access!=='restricted');
  assert(r.distance===null?sameLocality(p,r.place):r.distance<=10&&straightDistance(p,r.place)===r.distance);
  assert(section.includes('data-nearby-id="'+r.place.id+'"'));
  assert(section.includes(nearbyLabel(r)));
 }
 for(const r of catalog.routes.filter(r=>r.stops.includes(p.id)))assert(section.includes('href="'+r.path+'"'),p.id);
}
assert.equal(straightDistance({precision:'locality',lat:51,lon:42},{precision:'place',lat:51,lon:42}),null);
console.log('Nearby: '+cards+' cards, '+links+' suggestions; exact navigation only for distances, no duplicate editorial relations.');
