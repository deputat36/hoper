import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {journeyRecommendations,journeyDistanceLabel} from '../journey-recommendations.js';
import {straightDistance} from '../nearby.js';
import journeyRelations from '../data/journey-relations.js';
import {snapshotDate} from './place-insights-page.mjs';
const {relations,sources}=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const asOf=snapshotDate(sources);
assert.deepEqual(journeyRelations,relations.map(({from,to,type})=>({from,to,type})));
let sights=0,lodging=0,sightCards=0,lodgingCards=0;
for(const p of catalog.places){
 const recs=journeyRecommendations(p,catalog,{relations,asOf});
 const html=await readFile(new URL('..'+p.path+'index.html',import.meta.url),'utf8');
 const section=html.split('<!-- journey-suggestions:start -->')[1]?.split('<!-- journey-suggestions:end -->')[0];
 assert(section!==undefined,p.id);
 const nav=html.split('<!-- place-sections:start -->')[1]?.split('<!-- place-sections:end -->')[0];
 assert(nav!==undefined,p.id);
 const ids=[];
 const sightsAll=[...recs.sights,...recs.conditionalSights], lodgingAll=[...recs.lodging,...recs.conditionalLodging];
 assert.equal(section.includes('Условия посещения уточняются'),recs.conditionalSights.length>0,p.id+' conditional sights');
 assert.equal(section.includes('Условия проживания уточняются'),recs.conditionalLodging.length>0,p.id+' conditional lodging');
 assert(sightsAll.length<=4&&lodgingAll.length<=3,p.id+' combined limits');
 for(const [entries,attr,heading] of [[sightsAll,'nearby','nearby-h'],[lodgingAll,'lodging','lodging-h']]){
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
 assert.equal(section.includes('id="plans-h"'),recs.routes.length>0,p.id);
 for(const route of recs.routes)assert(section.includes('href="'+route.path+'"'),p.id);
 sights+=sightsAll.length;lodging+=lodgingAll.length;
 if(sightsAll.length)sightCards++;
 if(lodgingAll.length)lodgingCards++;
}
assert.equal(straightDistance({precision:'locality',lat:51,lon:42},{precision:'place',lat:51,lon:42}),null);
console.log('Public journey suggestions: '+JSON.stringify({sightCards,sights,lodgingCards,lodging}));
