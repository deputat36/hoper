export const priorityPhotoHints = {
  'bsk-crafts': 'Ищем фото входа и вывески Дома ремёсел со стороны Народной улицы.',
  'bsk-wooden-architecture-museum': 'Ищем общий вид стены с резными наличниками и входа в Дом ремёсел.',
  'bsk-museum': 'Ищем фото фасада и входа в музей на Советской, 5.',
  'bsk-city-park': 'Ищем фото входа или узнаваемой аллеи городского парка у Вороны.',
  'bsk-ferris-wheel': 'Ищем общий вид нового колеса обозрения с дорожки Городского парка.',
  'bsk-prokhorovsky-square': 'Ищем общий план сквера на Советской с бюстом Алексея Прохорова и подходом к нему.',
  'bsk-gorodskaya-uprava': 'Ищем угловой фасад городской управы на пересечении Свободы и Народной, чтобы был виден балкон.',
  'bsk-modern-cinema': 'Ищем фасад бывшего электротеатра «Модерн» на Свободы, 193, со стороны площади перед драмтеатром.',
  'bsk-chkalovtsy': 'Ищем общий вид мемориала со стороны улицы Чкалова. На снимке должен быть виден самолёт на постаменте.',
};

export const photoCategoryLabels={museums:'Музеи',culture:'Культура',history:'История',leisure:'Досуг',nature:'Природа',stay:'Ночлег'};
const hints={
 museums:'Фасад и вход, вывеска; экспозиция — если съёмка разрешена.',
 culture:'Узнаваемый фасад, вход или площадка; интерьер — с разрешения.',
 history:'Общий вид объекта, детали и памятная табличка, если она есть.',
 leisure:'Общий вид, подход к месту и реальные условия отдыха.',
 nature:'Характерный пейзаж, тропа или безопасный подход. Не заходите в закрытые зоны.',
 stay:'Внешний вид и территория; номера и удобства — с разрешения владельца.'
};
const stayHints={
 camping:'Площадка для палаток и доступные удобства; соблюдайте правила территории.',
 guesthouse:'Фасад, вход, комната и удобства — с разрешения владельца.',
 base:'Территория, домики и доступные зоны отдыха — с разрешения владельца.',
 hotel:'Фасад, вход, номер и санузел — с разрешения владельца.'
};
export function buildPhotoQueue(catalog){
 const featured=new Set(catalog.featured??[]),stops=new Set((catalog.routes??[]).flatMap(r=>r.stops));
 const missing=catalog.places.filter(p=>!p.cover).map(p=>{
  const priority=Object.hasOwn(priorityPhotoHints,p.id)?'specific':featured.has(p.id)?'featured':stops.has(p.id)?'route':'standard';
  return {id:p.id,name:p.name,path:p.path,region:p.region,area:p.area,locality:p.locality,category:p.category,
    priority,hint:priorityPhotoHints[p.id]??(p.category==='stay'?stayHints[p.lodgingType]:null)??hints[p.category]??'Узнаваемый общий вид места.'};
 });
 const rank={specific:0,featured:1,route:2,standard:3};
 const sort=(a,b)=>rank[a.priority]-rank[b.priority]||a.name.localeCompare(b.name,'ru')||a.id.localeCompare(b.id);
 missing.sort(sort);
 const grouped=new Map();
 for(const p of missing){const key=JSON.stringify([p.region,p.area,p.locality]);if(!grouped.has(key))grouped.set(key,{region:p.region,area:p.area,locality:p.locality,items:[]});grouped.get(key).items.push(p);}
 const groups=[...grouped.values()].sort((a,b)=>a.region.localeCompare(b.region,'ru')||a.area.localeCompare(b.area,'ru')||a.locality.localeCompare(b.locality,'ru'));
 return {total:catalog.places.length,covered:catalog.places.length-missing.length,missing,groups,priority:missing.filter(p=>p.priority!=='standard')};
}
