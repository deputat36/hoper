import {normalize,queryTerms,prepareSearch,nameRelevance,searchPlaces,matchesWord} from './search.js?v=search-language-1';
import {isUpcoming,occursOnLocalDate} from './event-core.js';
function eventDateIntent(term,now){
 const m=term.match(/^(?:афиша|события|мероприятия) (?:на )?(.+)$/u);
 if(!m)return null;
 const d=new Date(now+10800000),today=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()),fmt=t=>new Date(t).toISOString().slice(0,10);
 const value=m[1];
 if(value==='сегодня'||value==='завтра')return {dates:[fmt(today+(value==='завтра'?86400000:0))]};
 if(/^(?:ближайшие )?выходные$|^в выходные$/u.test(value)){
  const sat=today+(d.getUTCDay()===0?-1:6-d.getUTCDay())*86400000;
  return {dates:[fmt(sat),fmt(sat+86400000)]};
 }
 const months='января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
 const match=value.match(/^(\d{1,2}) ([а-я]+)(?: (\d{4})(?: года)?)?$/u);
 if(!match||!months.includes(match[2]))return null;
 const year=match[3]?Number(match[3]):d.getUTCFullYear(),month=months.indexOf(match[2]),day=Number(match[1]);
 const t=Date.UTC(year,month,day),check=new Date(t);
 if(year<1900||year>2100||check.getUTCFullYear()!==year||check.getUTCMonth()!==month||check.getUTCDate()!==day)return {invalid:true};
 return {dates:[fmt(t)]};
}
function calendarSearch(index,term,kind,now,includeArchive){
 if(kind&&kind!=='event')return null;
 const intent=eventDateIntent(term,now);
 if(!intent)return null;
 if(intent.invalid)return {rows:[],approximate:false,guidance:'Такой календарной даты нет. Проверьте число, месяц и год.',calendarDates:[]};
 const dates=intent.dates,local=new Date(now+10800000).toISOString().slice(0,10);
 const historical=dates.every(date=>date<local);
 const rows=index.map(x=>x.row).filter(row=>row.kind==='event'&&row.status==='scheduled'&&(historical?includeArchive:isUpcoming(row,now))&&dates.some(date=>occursOnLocalDate(row,date))).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)||a.id.localeCompare(b.id));
 const label=dates.map(d=>d.split('-').reverse().join('.')).join(' — ');
 const guidance=historical?(includeArchive?'Архив афиши на '+label+'.':'Дата '+label+' уже прошла. Включите архив событий или укажите другую дату.'):(rows.length?'Афиша на '+label+'. Уточните билеты у организатора.':'В каталоге пока нет предстоящих событий на '+label+'. Это не означает, что мероприятий нет.');
 return {rows,approximate:false,guidance,calendarDates:dates};
}

export const labels={place:'Места',route:'Маршруты',territory:'Территории',event:'События',collection:'Подборки',author:'Авторы',video:'Видео',organization:'Организации',service:'Услуги и активности',photo:'Фотографии',person:'Исторические личности',history:'Историческая хронология',article:'Краеведческие статьи'};
export const singular={place:'Место',route:'Маршрут',territory:'Территория',event:'Событие',collection:'Подборка',author:'Автор',video:'Видео',organization:'Организация',service:'Услуга / активность',photo:'Фотография',person:'Историческая личность',history:'Историческое событие',article:'Краеведческая статья'};
export function preparePortalIndex(rows){
 return rows.map(row=>({row,entry:prepareSearch({name:row.name,aliases:row.aliases,locality:row.context,intro:row.summary,intents:[row.keywords],lodgingType:row.lodgingType},singular[row.kind])}));
}
export function archived(row,now=Date.now()){return row.kind==='event'&&(row.status!=='scheduled'||Date.parse(row.end??row.start)<=now);}
function portalTerms(q){return queryTerms(q).map(t=>t.replace(/^(маршрут|событи|мероприяти|спектакл|афиш|подборк|путеводител|автор|видео|район|город|сплав|мастер-класс).*/u,'$1'));}
function matchGeneric(entry,terms){return terms.every(t=>entry.words.some(w=>matchesWord(w,t)));}


function localLodging(index,term,kind){
 if(kind&&kind!=='place')return null;
 const match=term.match(/^(?:где (?:остановиться(?: на ночь)?|переночевать)|гостиниц(?:а|ы|у|е|ами)?|ночлег) (?:в )?(борисоглебск(?:е|а)?|балашов(?:е|а)?)$/u);
 if(!match)return null;
 const city=match[1].startsWith('борисоглебск')?'борисоглебск':'балашов';
 const rows=index.map(x=>x.row).filter(r=>r.kind==='place'&&r.lodgingType&&normalize((r.context||'').split(' · ')[0])===city).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
 return {rows,approximate:false,guidance:rows.length?'Варианты размещения в выбранном городе из каталога. Условия, стоимость и наличие мест уточняйте у владельцев.':'В каталоге пока нет подходящих вариантов размещения в этом городе.'};
}

const tripSuggestions = [
 {
  query: /^(?:куда сходить|что посмотреть) с (?:детьми|семьей) (?:на |в )?выходн(?:ые|ых)$/u,
  paths: ['/podborki/borisoglebsk-s-detmi/'],
  guidance: 'Семейная подборка по Борисоглебску на 2–3 часа. Это идеи для прогулки, не расписание мероприятий; часы работы уточняйте.',
 },
 {
  query: /^(?:где (?:поесть|перекусить)|питание) в борисоглебске$/u,
  paths: ['/podborki/food/'],
  guidance: 'Подборка мест с описанными условиями питания в Прихопёрье, включая Борисоглебск и окрестности. Это не полный каталог кафе; уточните условия посещения.',
 },
 {
  query: /^(?:где купаться|куда поехать купаться)$/u,
  paths: ['/podborki/pool/'],
  guidance: 'Подборка мест с бассейнами. Доступ зависит от условий посещения; сведений о текущем разрешении купания в открытых водоёмах эта выдача не содержит.',
 },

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
  query: /^(?:(?:где|куда) (?:погулять|прогуляться|сходить) зимой|зимняя прогулка|прогулка зимой)(?: в борисоглебске)?$/u,
  paths: ['/podborki/parki-i-skvery/', '/temy/muzei/'],
  guidance: 'Подборки для прогулки и для отдыха в помещении. Перед выходом проверьте сезонный доступ и часы работы.',
 },
 {
  query: /^(?:(?:что посмотреть|куда сходить) (?:в борисоглебске )?|прогулка (?:в борисоглебске )?)(?:за|на) (?:два|2|три|3|два три|2 3) часа(?: в борисоглебске)?$/u,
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
 if(!term){
  if(!kind||!Object.hasOwn(labels,kind))return {rows:[],approximate:false};
  const rows=index.map(x=>x.row).filter(row=>(row.kind===kind||(kind==='place'&&row.alsoPlace))&&(includeArchive||!archived(row,now)));
  rows.sort((a,b)=>{
   if(kind==='event'){
    const aArchived=archived(a,now),bArchived=archived(b,now);
    if(aArchived!==bArchived)return Number(aArchived)-Number(bArchived);
    const dateOrder=aArchived?Date.parse(b.start)-Date.parse(a.start):Date.parse(a.start)-Date.parse(b.start);
    if(dateOrder)return dateOrder;
   }
   return a.name.localeCompare(b.name,'ru')||a.id.localeCompare(b.id);
  });
  return {rows,approximate:false};
 }
 if(!terms.length)return {rows:[],approximate:false};
 const calendar=calendarSearch(index,term,kind,now,includeArchive);if(calendar)return calendar;
 const lodging=localLodging(index,term,kind);if(lodging)return lodging;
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
