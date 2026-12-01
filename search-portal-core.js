import {normalize,queryTerms,prepareSearch,nameRelevance,searchPlaces} from './search.js';
export const labels={place:'Места',route:'Маршруты',territory:'Территории',event:'События',collection:'Подборки',author:'Авторы',video:'Видео',organization:'Организации',service:'Услуги и активности',photo:'Фотографии',person:'Исторические личности',history:'Историческая хронология',article:'Краеведческие статьи'};
export const singular={place:'Место',route:'Маршрут',territory:'Территория',event:'Событие',collection:'Подборка',author:'Автор',video:'Видео',organization:'Организация',service:'Услуга / активность',photo:'Фотография',person:'Историческая личность',history:'Историческое событие',article:'Краеведческая статья'};
export function preparePortalIndex(rows){
 return rows.map(row=>({row,entry:prepareSearch({name:row.name,aliases:row.aliases,locality:row.context,intro:row.summary,intents:[row.keywords],lodgingType:row.lodgingType},singular[row.kind])}));
}
export function archived(row,now=Date.now()){return row.kind==='event'&&(row.status!=='scheduled'||Date.parse(row.end??row.start)<=now);}
function portalTerms(q){return queryTerms(q).map(t=>t.replace(/^(маршрут|событи|мероприяти|спектакл|афиш|подборк|путеводител|автор|видео|район|город|сплав|мастер-класс).*/u,'$1'));}
function matchGeneric(entry,terms){return terms.every(t=>entry.words.some(w=>w.startsWith(t)&&(t!=='дет'||!w.startsWith('детал'))));}
export function searchPortal(index,{q='',kind='',includeArchive=false,now=Date.now()}={}){
 const term=normalize(q),terms=portalTerms(q);
 if(!term||!terms.length)return {rows:[],approximate:false};
 const allowed=index.filter(x=>(!kind||x.row.kind===kind||(kind==='place'&&x.row.alsoPlace))&&(includeArchive||!archived(x.row,now)));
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
