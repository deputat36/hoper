import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {journeyRecommendations,journeyDistanceLabel,validateRecommendationHolds} from '../journey-recommendations.js';
import {straightDistance} from '../nearby.js';
const visits=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const {relations}=visits;
const holds=validateRecommendationHolds(catalog,visits,JSON.parse(await readFile(new URL('../data/recommendation-holds.json',import.meta.url),'utf8')));
let sights=0,lodging=0,sightCards=0,lodgingCards=0,conditional=0,conditionalCards=0;
for(const p of catalog.places){
 const recs=journeyRecommendations(p,catalog,{relations,holds});
 const html=await readFile(new URL('..'+p.path+'index.html',import.meta.url),'utf8');
 const section=html.split('<!-- journey-suggestions:start -->')[1]?.split('<!-- journey-suggestions:end -->')[0];
 assert(section!==undefined,p.id);
 const nav=html.split('<!-- place-sections:start -->')[1]?.split('<!-- place-sections:end -->')[0];
 assert(nav!==undefined,p.id);
 const ids=[];
 for(const [entries,attr,heading] of [[recs.sights,'nearby','nearby-h'],[recs.lodging,'lodging','lodging-h'],[recs.conditional,'conditional','nearby-check-h']]){
  const found=[...section.matchAll(new RegExp('data-'+attr+'-id="([^"]+)"','g'))].map(m=>m[1]);
  assert.deepEqual(found,entries.map(r=>r.place.id),p.id+' '+attr);
  assert.equal(section.includes('id="'+heading+'"'),entries.length>0,p.id+' '+heading);
  assert.equal(nav.includes('href="#'+heading+'"'),entries.length>0,p.id+' navigation');
  ids.push(...found);
  for(const entry of entries){
   assert(section.includes('href="'+entry.place.path+'"'),p.id);
   assert(section.includes(journeyDistanceLabel(entry)),p.id);
  }
 }
 assert.equal(new Set(ids).size,ids.length,p.id+' duplicate');
 assert(ids.every(id=>!holds.has(id)),p.id+' held recommendation');
 assert.equal(html.includes('data-visit-hold="'+p.id+'"'),holds.has(p.id),p.id+' safety warning');
 conditional+=recs.conditional.length;if(recs.conditional.length)conditionalCards++;
 assert.equal(section.includes('id="plans-h"'),recs.routes.length>0,p.id);
 for(const route of recs.routes)assert(section.includes('href="'+route.path+'"'),p.id);
 sights+=recs.sights.length;lodging+=recs.lodging.length;
 if(recs.sights.length)sightCards++;
 if(recs.lodging.length)lodgingCards++;
}
assert.equal(straightDistance({precision:'locality',lat:51,lon:42},{precision:'place',lat:51,lon:42}),null);
console.log('Public journey suggestions: '+JSON.stringify({sightCards,sights,lodgingCards,lodging,conditionalCards,conditional}));
