import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {journeyRecommendations,journeyDistanceLabel} from '../journey-recommendations.js';
import {straightDistance,nearbyRecommendations} from '../nearby.js';
import {eligibleLodging} from '../features.js';
const asOf='2026-12-03';
const {relations}=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const base={region:'Область',area:'Район',locality:'Село',lat:51,lon:42,precision:'place',access:'open',nav:true,category:'history'};
const p=(id,extra={})=>({...base,id,name:id,...extra});
const origin=p('origin');
const fixtures=[origin,p('sight',{lon:42.01}),p('hotel',{category:'stay',lon:42.02}),p('far',{lon:43}),p('far-hotel',{category:'stay',lon:43}),p('unknown',{precision:'locality'}),p('other-locality',{precision:'locality',locality:'Другое'}),p('closed',{access:'restricted'}),p('related'),p('hotel-related',{category:'stay'}),p('hotel-unknown',{category:'stay',precision:'locality'}),p('hotel-20',{category:'stay',lon:42.24}),p('sight-20',{lon:42.24})];
const c={places:fixtures,routes:[{id:'route',stops:['origin','sight']},{id:'other',stops:['sight']}]};
const r=journeyRecommendations(origin,c,{relations:[{from:'origin',to:'related'},{from:'hotel-related',to:'origin'}]});
assert.deepEqual(r.sights.map(e=>e.place.id),['sight','unknown']);
assert.deepEqual(r.lodging.map(e=>e.place.id),['hotel','hotel-20','hotel-unknown']);
assert.deepEqual(r.routes.map(e=>e.id),['route']);
assert.match(journeyDistanceLabel(r.lodging[2]),/расстояние не уточнено/);
assert.match(journeyDistanceLabel(r.lodging[1]),/по прямой/);
assert.equal(journeyRecommendations(p('blank',{locality:'',precision:'locality'}),{places:[p('blank2',{locality:'',precision:'locality'})],routes:[]}).sights.length,0);
const before=JSON.stringify(catalog);
const counts={cards:catalog.places.length,oldStayInSights:0,oldFarInSights:0,sightCards:0,sightLinks:0,lodgingCards:0,lodgingLinks:0,routeCards:0,unknownDistanceLinks:0};
for(const place of catalog.places){
 const exclude=relations.flatMap(r=>r.from===place.id?[r.to]:r.to===place.id?[r.from]:[]);
 const old=nearbyRecommendations(place,catalog.places,{exclude});
 counts.oldStayInSights+=old.filter(e=>e.place.category==='stay').length;
 counts.oldFarInSights+=old.filter(e=>(straightDistance(place,e.place)??0)>10).length;
 const result=journeyRecommendations(place,catalog,{relations,asOf});
 const all=[...result.sights,...result.lodging];
 assert.equal(new Set(all.map(e=>e.place.id)).size,all.length,place.id);
 assert(result.sights.length<=4&&result.lodging.length<=3);
 if(result.sights.length)counts.sightCards++;
 if(result.lodging.length)counts.lodgingCards++;
 if(result.routes.length)counts.routeCards++;
 counts.sightLinks+=result.sights.length;counts.lodgingLinks+=result.lodging.length;
 for(const [entries,stay,radius] of [[result.sights,false,10],[result.lodging,true,20]]){
  for(const e of entries){
   assert(e.place.id!==place.id&&!exclude.includes(e.place.id)&&e.place.access!=='restricted');
   assert.equal(eligibleLodging(e.place,{asOf}),stay);
   assert.equal(e.distance,straightDistance(place,e.place));
   if(e.distance===null){counts.unknownDistanceLinks++;assert(e.local);}
   else assert(e.distance<=radius);
  }
 }
 assert.deepEqual(result.routes,catalog.routes.filter(r=>r.stops.includes(place.id)));
 assert.deepEqual(result,journeyRecommendations(place,catalog,{relations,asOf}));
}
for(const [start,id] of [['chigorak-dk','chigorak-lepota'],['repnoe-druzhina','repnoe-slyudyanochka']]){
 const place=catalog.places.find(p=>p.id===start);
 const visible=journeyRecommendations(place,catalog,{relations,asOf});
 const entry=visible.lodging.find(row=>row.place.id===id);
 assert(entry&&entry.local&&entry.distance===null,id);
 assert(!visible.sights.some(row=>row.place.id===id),id);
 const exclusion=journeyRecommendations(place,catalog,{relations,asOf,exclude:[id]});
 assert(!exclusion.lodging.some(row=>row.place.id===id),id);
 const expired=journeyRecommendations(place,catalog,{relations,asOf:'2027-04-03'});
 assert(!expired.lodging.some(row=>row.place.id===id),id);
}
assert.equal(JSON.stringify(catalog),before);
console.log('Journey recommendations audit: '+JSON.stringify(counts));
