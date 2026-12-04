import {straightDistance,nearbyLabel} from './nearby.js?v=module-unify-1';
import {recommendationHolds} from './trip-readiness.js?v=2';
import {eligibleLodging} from './features.js?v=insights-v1';
import featureData from './data/place-features.js';

// One allocation for all geographic recommendation blocks. Editorial links retain priority.
const collator=new Intl.Collator('ru-RU');
const textPresent=v=>typeof v==='string'&&v.trim().length>0;
const sameKnownLocality=(a,b)=>['region','area','locality'].every(k=>textPresent(a[k])&&textPresent(b[k])&&a[k]===b[k]);
const available=p=>p.access!=='restricted'&&!recommendationHolds.has(p.id);
function ranked(place,places,exclude,category,radius){
 return places.filter(p=>!exclude.has(p.id)&&available(p)&&category(p)).map(p=>({
  place:p,distance:straightDistance(place,p),local:sameKnownLocality(place,p)
 })).filter(e=>e.distance===null?e.local:e.distance<=radius)
 .sort((a,b)=>Number(a.distance===null)-Number(b.distance===null)||
  (a.distance??0)-(b.distance??0)||
  Number(Boolean(b.place.cover))-Number(Boolean(a.place.cover))||
  collator.compare(a.place.name,b.place.name)||a.place.id.localeCompare(b.place.id));
}
/**
 * Geographic suggestions, not travel times, access guarantees or hotel availability.
 * Exact points: sights within 10 km, lodging within 20 km by straight line.
 * Unknown points: only same fully identified locality; never override a known long distance.
 * No object is repeated across editorial links, sights and lodging.
 */
export function journeyRecommendations(place,catalog,{relations=[],exclude=[],asOf}={}){
 const used=new Set([place.id,...exclude]);
 for(const r of relations){
  if(r.from===place.id)used.add(r.to);
  if(r.to===place.id)used.add(r.from);
 }
 const take=(predicate,radius,limit)=>{
  const entries=ranked(place,catalog.places,used,predicate,radius).slice(0,limit);
  for(const entry of entries)used.add(entry.place.id);
  return entries;
 };
 const formerSites=new Set(relations.filter(r=>r.type==='relocated_to').map(r=>r.from));
 for(const id of formerSites)used.add(id);
 const sights=take(p=>p.category!=='stay'&&!featureData.records[p.id]?.lodging_available?.value,10,4);
 const lodging=take(p=>p.category==='stay',20,3);
 const remaining=3-lodging.length;
 if(remaining)lodging.push(...take(p=>p.category!=='stay'&&eligibleLodging(p,{asOf}),20,remaining));
 const routes=catalog.routes.filter(r=>r.stops.includes(place.id));
 return {sights,lodging,routes};
}
export const journeyDistanceLabel=nearbyLabel;
