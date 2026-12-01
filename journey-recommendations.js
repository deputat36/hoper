import {straightDistance,nearbyLabel} from './nearby.js';

// One allocation for all geographic recommendation blocks. Editorial links retain priority.
const collator=new Intl.Collator('ru-RU');
const textPresent=v=>typeof v==='string'&&v.trim().length>0;
const sameKnownLocality=(a,b)=>['region','area','locality'].every(k=>textPresent(a[k])&&textPresent(b[k])&&a[k]===b[k]);
const available=p=>['outdoor','schedule','booking','verify','open'].includes(p.access);
// A hold is an explicit editorial decision backed by an unchanged source fact.
// Rechecking an old source does not establish that the hazard has disappeared.
export function validateRecommendationHolds(catalog,visits,data){
 if(data?.schemaVersion!==1||!Array.isArray(data.holds))throw Error('Recommendation holds: invalid schema');
 const places=new Map(catalog.places.map(p=>[p.id,p])),out=new Map();
 for(const h of data.holds){
  const p=places.get(h.placeId),f=visits.places?.[h.placeId]?.facts?.[h.field];
  if(!p||out.has(h.placeId)||!['verify','restricted'].includes(p.access)||p.nav!==false||
     !f?.text?.trim()||f.source!==h.source||f.text!==h.text||!visits.sources?.[h.source])
   throw Error('Recommendation holds: stale or invalid evidence '+h.placeId);
  out.set(h.placeId,h);
 }
 return out;
}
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
export function journeyRecommendations(place,catalog,{relations=[],holds=new Map()}={}){
 const used=new Set([place.id,...holds.keys()]);
 for(const r of relations){
  if(r.from===place.id)used.add(r.to);
  if(r.to===place.id)used.add(r.from);
 }
 const take=(predicate,radius,limit)=>{
  const candidates=ranked(place,catalog.places,used,predicate,radius);
  const known=candidates.filter(e=>e.place.access!=='verify').slice(0,limit);
  const conditional=candidates.filter(e=>e.place.access==='verify').slice(0,limit-known.length);
  for(const entry of [...known,...conditional])used.add(entry.place.id);
  return {known,conditional};
 };
 const sights=take(p=>p.category!=='stay',10,4);
 const lodging=take(p=>p.category==='stay',20,3);
 const routes=catalog.routes.filter(r=>r.stops.includes(place.id));
 return {sights:sights.known,lodging:lodging.known,conditional:[...sights.conditional,...lodging.conditional],routes};
}
export const journeyDistanceLabel=nearbyLabel;
