import {hasMapPoint} from '../trip.js';
import {districtGuidePath} from './inzhavinsky-guide.mjs';

function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

export function decode(v){return String(v??"").replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g,c=>({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&#39;":"'","&nbsp;":" "}[c]));}

function areaId(registry,region,area){
 const r=registry.regions.find(x=>x.name===region),a=registry.areas.find(x=>x.regionId===r?.id&&x.name===area);
 if(!a)throw Error("Missing registered area "+region+" / "+area);
 return a.id;
}

export function patchAreaIds(html,registry){
 return html.replace(/<section class="geo-area"(?: id="[^"]+")?>(?=<h3>[^<]+<small>[^<]+<\/small><\/h3><div class="geo-localities"><details class="geo-locality" id="[^"]+" data-region="([^"]+)" data-area="([^"]+)")/g,(_match,region,area)=>'<section class="geo-area" id="'+esc(areaId(registry,decode(region),decode(area)))+'">');
}

export function buildSearchIndex(catalog,registry,eventData,videoData,geoHtml,guides,localityPages,providerEntries=[]){
 const rows=[],ids=new Set(),paths=new Set(),byPlace=new Map(catalog.places.map(p=>[p.id,p]));
 const category={nature:"Природа",museums:"Музеи",history:"История и архитектура",culture:"Культура",leisure:"Досуг и отдых",stay:"Ночлег"};
 const add=(row)=>{
  if(ids.has(row.id)||paths.has(row.path)||!row.name?.trim()||!/^\/[a-z0-9-]+\/(?:[a-z0-9-]+\/)?(?:[?#][^\s<>]*)?$/.test(row.path))throw Error("Invalid search entry "+row.id+" "+row.path);
  ids.add(row.id);paths.add(row.path);rows.push(row);
 };
 const brief=v=>String(v??"").slice(0,240);
 const dateLabel=v=>{const months=["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];return Number(v.slice(8,10))+" "+months[Number(v.slice(5,7))-1]+" "+v.slice(0,4)+", "+v.slice(11,16);};
 for(const p of catalog.places){
  const trail=registry.placeProfiles[p.id]==="trail"||p.profileKey==="trail";
  add({id:"place-"+p.id,kind:trail?"route":"place",name:p.name,path:p.path,context:[p.locality,p.area,p.region].filter(Boolean).join(" · "),summary:brief(p.lead||p.intro),keywords:[category[p.category],p.address,p.visual,p.see,...(p.intents||[]),trail?"маршрут экотропа":""].filter(Boolean).join(" "),...(p.aliases?.length?{aliases:p.aliases}:{}),...(p.lodgingType?{lodgingType:p.lodgingType}:{}),...(trail?{alsoPlace:true}:{}),...(hasMapPoint(p)?{mapPlace:p.id}:{})});
 }
 for(const r of catalog.routes){
  const stops=r.stops.map(id=>byPlace.get(id)).filter(Boolean);
  add({id:"route-"+r.id,kind:"route",name:r.name,path:r.path,context:r.area,summary:brief(r.summary),keywords:["маршрут поездка прогулка",...stops.flatMap(p=>[p.name,p.locality,p.area,p.region])].join(" ")});
 }
 const known=new Map(Object.entries(localityPages).map(([id,p])=>[JSON.stringify([p.region,p.area,p.locality]),"/goroda/"+id+"/"]));
 const regionPaths=new Map([...geoHtml.matchAll(/<section class="geo-region" id="[^"]+"><h2><a href="([^"]+)">([^<]+)<\/a>/g)].map(m=>[decode(m[2]),m[1]]));
 for(const r of registry.regions)add({id:r.id,kind:"territory",name:r.name,path:regionPaths.get(r.name),context:"Область",summary:"Территориальный путеводитель",keywords:"область регион"});
 for(const a of registry.areas){
  const region=registry.regions.find(r=>r.id===a.regionId)?.name;
  if(!geoHtml.includes('id="'+a.id+'"'))throw Error("Missing area anchor "+a.id);
  const guide = districtGuidePath(region,a.name);
  add({id:a.id,kind:"territory",name:a.name,path:guide??"/territorii/#"+a.id,context:region,
   summary:guide?"Места, маршруты и условия посещения":"Места в каталоге этой территории",
   keywords:"район городской округ территория"});
 }
 const groups=[...geoHtml.matchAll(/<details class="geo-locality" id="([^"]+)" data-region="([^"]+)" data-area="([^"]+)" data-locality="([^"]+)">/g)];
 for(const [,anchor,r,a,l] of groups){
  const [region,area,locality]=[r,a,l].map(decode);
  const aId=areaId(registry,region,area),item=registry.localities.find(x=>x.areaId===aId&&x.name===locality);
  if(!item)throw Error("Missing locality registry "+locality);
  const guide=known.get(JSON.stringify([region,area,locality]));
  add({id:item.id,kind:"territory",name:locality,path:guide??"/territorii/#"+anchor,context:area+" · "+region,summary:guide?"Мини-путеводитель":"Места в территориальном каталоге",keywords:"населённый пункт территория город село посёлок"});
 }
 for(const s of eventData.occurrences){
  const e=eventData.events[s.eventId],v=byPlace.get(s.venueId);
  add({id:"event-"+s.id,kind:"event",name:e.title,path:"/afisha/#"+s.id,context:dateLabel(s.start)+" · "+v.name+" · "+v.locality,summary:e.kind+(e.minimumAge===null?"":" · "+e.minimumAge+"+")+(s.status==="cancelled"?" · Отменено":s.status==="postponed"?" · Перенесено":""),keywords:"афиша событие мероприятие "+e.kind+" "+v.region+" "+v.area+" "+v.locality,start:s.start,end:s.end,status:s.status});
 }
 for(const [path,name,summary] of guides)add({id:"guide-"+path.split("/")[1]+"-"+path.split("/")[2],kind:"collection",name,path,context:path.startsWith("/temy/")?"Тема поездки":"Тематическая подборка",summary:brief(summary),keywords:"подборка путеводитель"});
 for(const [id,a] of Object.entries(videoData.contributors)){
  if(a.publicProfile!==true)continue;
  add({id:"author-"+id,kind:"author",name:a.name,path:"/avtory/"+id+"/",context:a.projectName,summary:brief(a.projectDescription),keywords:"автор путешественник видеоблог "+a.projectName,aliases:[a.projectName]});
 }
 for(const v of videoData.videos){
  if(v.published!==true)continue;
  const author=videoData.contributors[v.contributorId];
  const linked=v.placeIds.map(id=>byPlace.get(id)).filter(Boolean);
  const linkedRoutes=catalog.routes.filter(r=>v.routeIds.includes(r.id));
  // Library search accepts title text; append author filter to disambiguate matching titles.
  const path="/video/?q="+encodeURIComponent(v.title)+"&author="+encodeURIComponent(v.contributorId);
  // Same title/author may describe two different videos: keep a single search target for that library filter.
  if(paths.has(path))continue;
  add({id:"video-"+v.id,kind:"video",name:v.title,path,context:author.name,summary:brief(v.description),keywords:["видео видеоролик",...linked.flatMap(p=>[p.name,p.locality,p.region]),...linkedRoutes.map(r=>r.name)].join(" ")});
 }
 for(const entry of providerEntries)add(entry);
 return rows.sort((a,b)=>a.id.localeCompare(b.id,"en"));
}

export function serializeSearchIndex(rows){return "// Generated public search index. Edit source catalogues, not this file.\nexport default "+JSON.stringify(rows)+";\n";}
