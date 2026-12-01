export function articleRows(data,catalog,visits,people,timeline){
 if(data.schemaVersion!==1||!Array.isArray(data.articles))throw Error('Article schema');
 const ids=new Set(),places=new Map(catalog.places.map(p=>[p.id,p])),persons=new Map(people.people.map(p=>[p.id,p])),events=new Map(timeline.events.map(e=>[e.id,e])),routes=new Map(catalog.routes.filter(r=>r.published).map(r=>[r.id,r]));
 const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
 return data.articles.map(a=>{
  if(!/^article-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a.id)||ids.has(a.id)||!a.title?.trim()||!a.summary?.trim()||!a.category?.trim()||!Array.isArray(a.sections)||!a.sections.length||![a.personIds,a.historyIds,a.routeIds].every(unique))throw Error('Invalid article '+a.id);
  ids.add(a.id);const facts=new Set(),linked=new Map();
  const sections=a.sections.map(s=>{if(!s.heading?.trim()||!s.text?.trim()||!Array.isArray(s.facts))throw Error('Invalid article section '+a.id);return {...s,facts:s.facts.map(r=>{const place=places.get(r.placeId),evidence=visits.places[r.placeId]?.facts?.[r.fact],source=visits.sources[evidence?.source],key=r.placeId+'|'+r.fact;if(!place||!evidence?.text?.trim()||!source?.url?.startsWith('https://')||facts.has(key))throw Error('Invalid article evidence '+a.id+' '+key);facts.add(key);linked.set(place.id,place);return {...r,place,evidence,source};})};});
  if(!facts.size)throw Error('Article without evidence '+a.id);
  const relatedPeople=a.personIds.map(id=>{const p=persons.get(id);if(!p||!p.links.some(l=>linked.has(l.placeId)))throw Error('Invalid article person '+id);return {...p,path:'/lyudi/'+id.slice(7)+'/'};});
  const relatedHistory=a.historyIds.map(id=>{const e=events.get(id);if(!e||!linked.has(e.placeId))throw Error('Invalid article history '+id);return {...e,path:'/istoriya/#'+id};});
  const relatedRoutes=a.routeIds.map(id=>{const r=routes.get(id);if(!r||!r.stops.some(id=>linked.has(id)))throw Error('Invalid article route '+id);return r;});
  const cover=a.coverPlaceId?linked.get(a.coverPlaceId)?.cover:null;if(a.coverPlaceId&&(!cover?.src||!cover.source||!cover.licenseUrl||!cover.author))throw Error('Invalid article cover '+a.id);
  return {...a,path:'/stati/'+a.id.slice(8)+'/',sections,places:[...linked.values()],relatedPeople,relatedHistory,relatedRoutes,cover};
 });
}
export function articleSearchRows(rows){return rows.map(a=>({id:a.id,kind:'article',name:a.title,path:a.path,context:a.category+' · '+[...new Set(a.places.map(p=>p.locality))].join(', '),summary:a.summary,keywords:['краеведение статья история',a.category,...a.places.flatMap(p=>[p.name,p.locality,p.region]),...a.relatedPeople.flatMap(p=>[p.name,...p.aliases])].join(' ')}));}
