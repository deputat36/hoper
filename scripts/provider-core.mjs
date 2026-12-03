export const serviceKinds={"excursion":"Экскурсии","rental":"Прокат","activity":"Самостоятельные активности","lodging":"Размещение","workshop":"Мастер-классы","performance":"Спектакли"};

export function validateProviders(data,catalog,visits){
 const fail=m=>{throw Error("Providers: "+m);},places=new Set(catalog.places.map(p=>p.id)),seen=new Set(),orgs=new Set(),slots=new Set();
 if(data.schemaVersion!==1||!Array.isArray(data.organizations)||!Array.isArray(data.services))fail("invalid schema");
 const id=(v,prefix)=>typeof v==="string"&&v.startsWith(prefix)&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)&&!seen.has(v)&&!places.has(v)&&!catalog.routes.some(r=>r.id===v);
 for(const o of data.organizations){
  if(!id(o.id,"org-")||!places.has(o.placeId)||!Object.hasOwn(visits.sources,o.source)||!Object.values(visits.places[o.placeId]?.facts??{}).some(f=>f.source===o.source))fail("invalid organization "+o.id);
  if(slots.has(o.placeId))fail("duplicate organization reference "+o.placeId);
  slots.add(o.placeId);seen.add(o.id);orgs.add(o.id);
 }
 for(const s of data.services){
  if(!id(s.id,"svc-")||!orgs.has(s.providerId)||!places.has(s.placeId)||!Object.hasOwn(serviceKinds,s.kind)||typeof s.name!=="string"||!s.name.trim()||!Array.isArray(s.factKeys)||!s.factKeys.length||new Set(s.factKeys).size!==s.factKeys.length)fail("invalid service "+s.id);
  const draft=visits.places[s.placeId];
  for(const key of s.factKeys){const f=draft?.facts?.[key];if(!f||!f.text?.trim()||!Object.hasOwn(visits.sources,f.source))fail("missing service evidence "+s.id+" / "+key);}
  if(s.question!==undefined){const qs=(draft?.questions??[]).filter(q=>q.question===s.question);if(qs.length!==1||!qs[0].answer?.trim()||!Object.hasOwn(visits.sources,qs[0].source))fail("missing service question "+s.id);}
  seen.add(s.id);
 }
 return true;
}

export function providerRows(data,catalog,visits){
 validateProviders(data,catalog,visits);
 const places=new Map(catalog.places.map(p=>[p.id,p]));
 const organizations=data.organizations.map(o=>({...o,place:places.get(o.placeId),evidence:visits.sources[o.source]}));
 const byOrg=new Map(organizations.map(o=>[o.id,o]));
 const services=data.services.map(s=>{
  const draft=visits.places[s.placeId],facts=s.factKeys.map(k=>draft.facts[k]);
  if(s.question!==undefined){const q=draft.questions.find(q=>q.question===s.question);facts.push({text:q.answer,source:q.source});}
  const source=draft.action&&visits.sources[draft.action.source];
  const action=source&&typeof draft.action.label==="string"&&draft.action.label.trim()&&/^https?:\/\//i.test(source.url)?{label:draft.action.label,evidence:source}:null;
  return {...s,place:places.get(s.placeId),provider:byOrg.get(s.providerId),facts:facts.map(f=>({...f,evidence:visits.sources[f.source]})),action};
 });
 return {organizations,services};
}

export function providerSearchRows(rows){
 return [...rows.organizations.map(o=>({id:o.id,kind:"organization",name:o.place.name,path:"/uslugi/#"+o.id,context:[o.place.locality,o.place.region].join(" · "),summary:"Организация или площадка: услуги и условия посещения.",keywords:"организация оператор "+rows.services.filter(s=>s.providerId===o.id).map(s=>s.name).join(" ")})),...rows.services.map(s=>({id:s.id,kind:"service",name:s.name,path:"/uslugi/#"+s.id,context:[s.place.locality,s.place.region,s.provider.place.name].join(" · "),summary:s.facts[0].text.slice(0,240),keywords:["услуга активность",serviceKinds[s.kind],s.place.name,...s.facts.map(f=>f.text)].join(" ")}))];
}
