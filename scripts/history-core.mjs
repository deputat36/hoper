export const relationNames={"lived_at":"Жил здесь","commemorated_at":"Памятное место","worked_at":"Работал здесь","created_at":"Создавал здесь","documented_at":"Связанные материалы и история","works_held_at":"Собрание произведений","built":"Построил здание"};
export function historicalRows(data,catalog,visits){
 if(data.schemaVersion!==1||!Array.isArray(data.people))throw Error('Historical people schema');
 const ids=new Set(),places=new Map(catalog.places.map(p=>[p.id,p]));
 const sources={...visits.sources};
 for(const [id,s] of Object.entries(data.sources??{})){
  if(!/^history-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)||Object.hasOwn(sources,id)||!s.label?.trim()||!/^https:\/\/[^ ]+$/.test(s.url)||!/^\d{4}-\d{2}-\d{2}$/.test(s.checked))throw Error('Invalid historical source '+id);
  sources[id]=s;
 }
 return data.people.map(person=>{
  if(!/^person-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(person.id)||ids.has(person.id)||!person.name?.trim()||!person.role?.trim()||!person.summary?.trim()||!Array.isArray(person.aliases)||person.aliases.some(a=>typeof a!=='string'||!a.trim())||!Array.isArray(person.links)||!person.links.length)throw Error('Invalid historical person '+person.id);
  ids.add(person.id);const seen=new Set();
  const links=person.links.map(link=>{
   const place=places.get(link.placeId);
   if(Boolean(link.fact)===Boolean(link.evidence))throw Error('Invalid historical connection '+person.id+' '+link.placeId);
   const fact=link.fact?visits.places[link.placeId]?.facts?.[link.fact]:link.evidence,source=sources[fact?.source];
   if(!place||!Object.hasOwn(relationNames,link.kind)||!fact?.text?.trim()||!source?.url?.startsWith('https://')||!source.label||seen.has(link.placeId+'|'+link.kind))throw Error('Invalid historical connection '+person.id+' '+link.placeId);
   seen.add(link.placeId+'|'+link.kind);
   return {...link,place,evidence:fact,source};
  });
  return {...person,path:'/lyudi/'+person.id.slice(7)+'/',links};
 });
}
export function historicalSearchRows(rows){
 return rows.map(p=>({id:p.id,kind:'person',name:p.name,path:p.path,context:p.role+' · '+[...new Set(p.links.map(l=>l.place.locality))].join(', '),summary:p.summary,keywords:['историческая личность история краеведение',p.role,...p.links.flatMap(l=>[l.place.name,l.place.locality,l.place.region])].join(' '),aliases:p.aliases}));
}
