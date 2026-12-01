import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {journeyRecommendations,journeyDistanceLabel,validateRecommendationHolds} from '../journey-recommendations.js';
import {straightDistance,nearbyRecommendations} from '../nearby.js';
const visits=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const {relations}=visits;
const holds=validateRecommendationHolds(catalog,visits,JSON.parse(await readFile(new URL('../data/recommendation-holds.json',import.meta.url),'utf8')));
assert(holds.has('novohopersk-krymskaya-gorka'));
assert.throws(()=>validateRecommendationHolds(catalog,visits,{schemaVersion:1,holds:[{...holds.get('novohopersk-krymskaya-gorka'),text:'changed'}]}),/invalid evidence/);
const base={region:'Область',area:'Район',locality:'Село',lat:51,lon:42,precision:'place',access:'outdoor',nav:true,category:'history'};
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
const uncertain=p('uncertain',{access:'verify',nav:false,lon:42.001});
const held=p('held',{access:'verify',nav:false,lon:42.002});
const certain=p('certain',{lon:42.05});
const fixture=journeyRecommendations(origin,{places:[origin,uncertain,held,certain],routes:[]},{holds:new Map([['held',{}]])});
assert.deepEqual(fixture.sights.map(e=>e.place.id),['certain']);
assert.deepEqual(fixture.conditional.map(e=>e.place.id),['uncertain']);
const before=JSON.stringify(catalog);
const counts={cards:catalog.places.length,oldStayInSights:0,oldFarInSights:0,sightCards:0,sightLinks:0,lodgingCards:0,lodgingLinks:0,routeCards:0,unknownDistanceLinks:0,conditionalCards:0,conditionalLinks:0};
for(const place of catalog.places){
 const exclude=relations.flatMap(r=>r.from===place.id?[r.to]:r.to===place.id?[r.from]:[]);
 const old=nearbyRecommendations(place,catalog.places,{exclude});
 counts.oldStayInSights+=old.filter(e=>e.place.category==='stay').length;
 counts.oldFarInSights+=old.filter(e=>(straightDistance(place,e.place)??0)>10).length;
 const result=journeyRecommendations(place,catalog,{relations,holds});
 const all=[...result.sights,...result.lodging,...result.conditional];
 assert.equal(new Set(all.map(e=>e.place.id)).size,all.length,place.id);
 assert(result.sights.length+result.conditional.filter(e=>e.place.category!=='stay').length<=4&&result.lodging.length+result.conditional.filter(e=>e.place.category==='stay').length<=3);
 assert(result.conditional.every(e=>e.place.access==='verify'));
 assert([...result.sights,...result.lodging].every(e=>e.place.access!=='verify'));
 assert(all.every(e=>!holds.has(e.place.id)));
 if(result.conditional.length)counts.conditionalCards++;
 counts.conditionalLinks+=result.conditional.length;
 if(result.sights.length)counts.sightCards++;
 if(result.lodging.length)counts.lodgingCards++;
 if(result.routes.length)counts.routeCards++;
 counts.sightLinks+=result.sights.length;counts.lodgingLinks+=result.lodging.length;
 for(const [entries,stay,radius] of [[[...result.sights,...result.conditional.filter(e=>e.place.category!=='stay')],false,10],[[...result.lodging,...result.conditional.filter(e=>e.place.category==='stay')],true,20]]){
  for(const e of entries){
   assert(e.place.id!==place.id&&!exclude.includes(e.place.id)&&e.place.access!=='restricted');
   assert.equal(e.place.category==='stay',stay);
   assert.equal(e.distance,straightDistance(place,e.place));
   if(e.distance===null){counts.unknownDistanceLinks++;assert(e.local);}
   else assert(e.distance<=radius);
  }
 }
 assert.deepEqual(result.routes,catalog.routes.filter(r=>r.stops.includes(place.id)));
 assert.deepEqual(result,journeyRecommendations(place,catalog,{relations,holds}));
}
assert.equal(JSON.stringify(catalog),before);
console.log('Journey recommendations audit: '+JSON.stringify(counts));
