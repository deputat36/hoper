export const pointKinds={"visitor_center":"Визит-центр","start":"Начало маршрута","finish":"Конец маршрута","overnight":"Туристическая стоянка","meeting":"Место встречи","parking":"Парковка","entrance":"Вход"};

function dms(v,max){const m=typeof v==="string"&&v.match(/^(\d{1,3})°(\d{1,2})′(\d{1,2}(?:,\d+)?)″$/);if(!m)return null;const [d,min,sec]=[Number(m[1]),Number(m[2]),Number(m[3].replace(",","."))];return min<60&&sec<60&&d+min/60+sec/3600<=max?d+min/60+sec/3600:null;}

export function navigationRows(data,catalog,visits){
 const fail=m=>{throw Error("Navigation: "+m);},places=new Map(catalog.places.map(p=>[p.id,p])),ids=new Set();
 if(data.schemaVersion!==1||!Array.isArray(data.points))fail("invalid schema");
 return data.points.map(p=>{
  if(!/^nav-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.id)||ids.has(p.id)||places.has(p.id)||catalog.routes.some(r=>r.id===p.id)||!Object.hasOwn(pointKinds,p.kind)||!p.name?.trim()||!p.note?.trim()||!["verify","restricted"].includes(p.access)||!Array.isArray(p.placeIds)||!p.placeIds.length||new Set(p.placeIds).size!==p.placeIds.length||p.placeIds.some(id=>!places.has(id)))fail("invalid point "+p.id);
  ids.add(p.id);
  const ref=p.evidence,draft=visits.places[ref?.placeId];
  if(!p.placeIds.includes(ref?.placeId)||!draft||Boolean(ref.field)===Boolean(ref.question))fail("invalid evidence reference "+p.id);
  let f;
  if(ref.field)f=draft.facts?.[ref.field];
  else{const q=(draft.questions??[]).filter(q=>q.question===ref.question);if(q.length===1)f={text:q[0].answer,source:q[0].source};}
  if(!f?.text?.trim()||!Object.hasOwn(visits.sources,f.source))fail("missing evidence "+p.id);
  const c=p.coordinates;let lat=null,lon=null,coordinateLabel="Координаты не установлены",addressUrl="";
  if(c?.type==="catalog_reference"){
   const place=places.get(c.placeId);
   if(p.kind!=="visitor_center"||!p.placeIds.includes(c.placeId)||place?.precision!=="place"||!Number.isFinite(place.lat)||!Number.isFinite(place.lon)||Math.abs(place.lat)>90||Math.abs(place.lon)>180||(!place.lat&&!place.lon))fail("invalid catalog reference "+p.id);
   lat=place.lat;lon=place.lon;coordinateLabel="Метка визит-центра из каталога, не подтверждённый вход";
   if(p.addressSearch===true&&p.access==="verify"&&place.address)addressUrl="https://yandex.ru/maps/?text="+encodeURIComponent([place.region,place.locality,place.address].join(", "));
  }else if(c?.type==="published_dms"){
   lat=dms(c.lat,90);lon=dms(c.lon,180);
   if(p.kind!=="overnight"||p.access!=="restricted"||lat===null||lon===null||!f.text.includes(c.lat)||!f.text.includes(c.lon)||!(f.text.includes(c.lat+" с. ш.; "+c.lon)||f.text.includes(c.lat+"; "+c.lon)))fail("invalid source coordinates "+p.id);
   coordinateLabel=c.lat+" с. ш.; "+c.lon+" в. д. · по опубликованной схеме";
  }else if(c?.type!=="none")fail("invalid coordinate type "+p.id);
  if(p.addressSearch===true&&!addressUrl)fail("unsafe navigation "+p.id);
  return {...p,lat,lon,coordinateLabel,addressUrl,sourceId:f.source,source:visits.sources[f.source],evidenceText:f.text,primary:places.get(p.placeIds[0]),routable:false};
 });
}
