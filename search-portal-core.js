import {normalize,queryTerms,prepareSearch,nameRelevance,searchPlaces} from './search.js';
export const labels={place:'Места',route:'Маршруты',territory:'Территории',event:'События',collection:'Подборки',author:'Авторы',video:'Видео',organization:'Организации',service:'Услуги и активности',photo:'Фотографии',person:'Исторические личности',history:'Историческая хронология',article:'Краеведческие статьи'};
export const singular={place:'Место',route:'Маршрут',territory:'Территория',event:'Событие',collection:'Подборка',author:'Автор',video:'Видео',organization:'Организация',service:'Услуга / активность',photo:'Фотография',person:'Историческая личность',history:'Историческое событие',article:'Краеведческая статья'};
export function preparePortalIndex(rows){
 return rows.map(row=>({row,entry:prepareSearch({name:row.name,aliases:row.aliases,locality:row.context,intro:row.summary,intents:[row.keywords],lodgingType:row.lodgingType},singular[row.kind])}));
}
export function archived(row,now=Date.now()){return row.kind==='event'&&(row.status!=='scheduled'||Date.parse(row.end??row.start)<=now);}
function portalTerms(q){return queryTerms(q).map(t=>t.replace(/^(маршрут|событи|мероприяти|спектакл|афиш|подборк|путеводител|автор|видео|район|город|сплав|мастер-класс).*/u,'$1'));}
function matchGeneric(entry,terms){return terms.every(t=>entry.words.some(w=>w.startsWith(t)&&(t!=='дет'||!w.startsWith('детал'))));}

const tripSuggestions = [
 {
  query: /^(?:отдых с (?:возможностью ночлега|ночлегом)|где (?:переночевать|остановиться на ночь))$/u,
  paths: ['/temy/nochleg/'],
  guidance: 'В путеводителе собраны места для ночлега и площадки досуга с возможностью размещения.',
 },
 {
  query: /^(?:(?:исторический центр )?борисоглебск(?:а)?|(?:что посмотреть|куда сходить|прогулка) в борисоглебске) (?:за|на) полдня$/u,
  paths: ['/marshruty/borisoglebsk-center/'],
  guidance: 'Пешая прогулка по историческому центру Борисоглебска. Четыре остановки можно открыть в планировщике.',
 },
 {
  query: /^(?:(?:куда сходить|что посмотреть) (?:в борисоглебске )?|борисоглебск )с (?:детьми|семьей) (?:за|на) (?:два|2|два три|2 3) часа(?: в борисоглебске)?$/u,
  paths: ['/podborki/borisoglebsk-s-detmi/'],
  guidance: 'Семейный план на 2–3 часа в Борисоглебске. Две остановки и запасной вариант в помещении.',
 },
 {
  query: /^(?:(?:где|куда) (?:погулять|прогуляться|сходить) зимой|зимняя прогулка|прогулка зимой)$/u,
  paths: ['/podborki/parki-i-skvery/', '/temy/muzei/'],
  guidance: 'Подборки для прогулки и для отдыха в помещении. Перед выходом проверьте сезонный доступ и часы работы.',
 },
 {
  query: /^(?:(?:что посмотреть|куда сходить) (?:в борисоглебске )?|прогулка (?:в борисоглебске )?)(?:за|на) (?:два|2|два три|2 3) часа(?: в борисоглебске)?$/u,
  paths: ['/podborki/borisoglebsk-po-puti/', '/marshruty/borisoglebsk-center/'],
  guidance: 'Идеи для короткой остановки в Борисоглебске. Выберите часть маршрута и заложите время на дорогу и посещение.',
 },
 {
  query: /^(?:где (?:поесть|перекусить)|кафе|питание) (?:по дороге|по пути)$/u,
  paths: ['/podborki/food/'],
  guidance: 'Места с описанными условиями питания. Сверьте адрес со своим маршрутом и уточните, принимают ли гостей без проживания.',
 },
];

export function searchPortal(index,{q='',kind='',includeArchive=false,now=Date.now()}={}){
 const term=normalize(q),terms=portalTerms(q);
 if(!term||!terms.length)return {rows:[],approximate:false};
 const allowed=index.filter(x=>(!kind||x.row.kind===kind||(kind==='place'&&x.row.alsoPlace))&&(includeArchive||!archived(x.row,now)));
 if(!kind){
  const suggestion=tripSuggestions.find(({query})=>query.test(term));
  if(suggestion){
   const rows=suggestion.paths.map(path=>allowed.find(({row})=>row.path===path)?.row).filter(Boolean);
   if(rows.length)return {rows,approximate:false,guidance:suggestion.guidance};
  }
 }
 const places=allowed.filter(x=>x.row.kind==='place'||x.row.alsoPlace);
 const other=allowed.filter(x=>x.row.kind!=='place'&&!x.row.alsoPlace);
 const p=searchPlaces(places.map(x=>x.entry),terms);
 const matched=new Set(p.approximate?[]:p.matches);
 let hits=[...places.filter(x=>matched.has(x.entry)),...other.filter(x=>matchGeneric(x.entry,terms))];
 let approximate=false;
 if(!hits.length){
  const fallback=searchPlaces(allowed.map(x=>x.entry),terms);
  if(fallback.approximate){const found=new Set(fallback.matches);hits=allowed.filter(x=>found.has(x.entry));approximate=hits.length>0;}
 }
 function rank(x){
  const n=normalize(x.row.name),aliases=(x.row.aliases||[]).map(normalize);
  return (n===term?1000:aliases.includes(term)?950:n.startsWith(term)?200:n.includes(term)?100:0)+nameRelevance(x.entry,terms)*20;
 }
 hits.sort((a,b)=>rank(b)-rank(a)||a.row.name.localeCompare(b.row.name,'ru')||a.row.id.localeCompare(b.row.id));
 return {rows:hits.map(x=>x.row),approximate};
}
