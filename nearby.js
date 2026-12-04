import {canNavigate} from './trip.js?v=storage-status-1';

export const sameLocality=(a,b)=>a.region===b.region&&a.area===b.area&&a.locality===b.locality;
export function straightDistance(a,b){
 if(!canNavigate(a)||!canNavigate(b))return null;
 const rad=Math.PI/180,lat1=a.lat*rad,lat2=b.lat*rad;
 const h=Math.sin((lat2-lat1)/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin((b.lon-a.lon)*rad/2)**2;
 return 6371*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
// Geographic suggestions are not evidence of a historical relationship or permission to enter.
export function nearbyRecommendations(place,places,{exclude=[],limit=4}={}){
 const omitted=new Set([place.id,...exclude]);
 const collator=new Intl.Collator('ru-RU');
 const candidates=places.filter(p=>!omitted.has(p.id)&&p.access!=='restricted').map(p=>{
  const distance=straightDistance(place,p);
  return {place:p,distance,local:sameLocality(place,p)};
 }).filter(x=>x.local||(x.distance!==null&&x.distance<=10));
 const rank=x=>x.distance!==null&&x.distance<=10?0:x.local?1:2;
 candidates.sort((a,b)=>rank(a)-rank(b)||
  (rank(a)===0?a.distance-b.distance:0)||
  Number(a.place.category==='stay')-Number(b.place.category==='stay')||
  Number(Boolean(b.place.cover))-Number(Boolean(a.place.cover))||
  collator.compare(a.place.name,b.place.name)||a.place.id.localeCompare(b.place.id));
 return candidates.slice(0,limit).map(x=>({...x,distance:x.distance!==null&&x.distance<=10?x.distance:null}));
}
export function nearbyLabel(entry){
 if(entry.distance===null)return 'В том же населённом пункте · расстояние не уточнено';
 if(entry.distance<0.1)return 'Менее 100 м по прямой';
 return new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(entry.distance)+' км по прямой';
}
