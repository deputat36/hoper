export const relationNames={"lived_at":"Жил здесь","commemorated_at":"Памятное место","worked_at":"Работал здесь","created_at":"Создавал здесь"};
export function historicalRows(data,catalog,visits){
 if(data.schemaVersion!==1||!Array.isArray(data.people))throw Error('Historical people schema');
 const ids=new Set(),places=new Map(catalog.places.map(p=>[p.id,p]));
 return data.people.map(person=>{
  if(!/^person-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(person.id)||ids.has(person.id)||!person.name?.trim()||!person.role?.trim()||!person.summary?.trim()||!Array.isArray(person.aliases)||person.aliases.some(a=>typeof a!=='string'||!a.trim())||!Array.isArray(person.links)||!person.links.length)throw Error('Invalid historical person '+person.id);
  ids.add(person.id);const seen=new Set();
  const links=person.links.map(link=>{
   const place=places.get(link.placeId),fact=visits.places[link.placeId]?.facts?.[link.fact],source=visits.sources[fact?.source];
   if(!place||!Object.hasOwn(relationNames,link.kind)||!fact?.text?.trim()||!source?.url?.startsWith('https://')||!source.label||seen.has(link.placeId+'|'+link.kind))throw Error('Invalid historical connection '+person.id+' '+link.placeId);
   seen.add(link.placeId+'|'+link.kind);
   return {...link,place,evidence:fact,source};
  });
  return {...person,path:'/lyudi/#'+person.id,links};
 });
}
export function historicalSearchRows(rows){
 return rows.map(p=>({id:p.id,kind:'person',name:p.name,path:p.path,context:p.role+' · '+[...new Set(p.links.map(l=>l.place.locality))].join(', '),summary:p.summary,keywords:['историческая личность история краеведение',p.role,...p.links.flatMap(l=>[l.place.name,l.place.locality,l.place.region])].join(' '),aliases:p.aliases}));
}
