import {readFile,writeFile} from 'node:fs/promises';
import localityPages from '../data/locality-pages.js';
import {canNavigate} from '../trip.js';
import {guideText as esc,guideVideoLink} from '../collection-content.js';
import {publishedPlaceVideoCounts,videosFor} from '../vk-videos.js';
import {eventRows} from '../event-core.js';
import {localityEventRows,renderLocalityEvents} from './event-pages.mjs';
const labels={history:'История',museums:'Музеи',nature:'Природа',culture:'Культура',leisure:'Досуг',stay:'Ночлег'};
const access={booking:'По записи',schedule:'По расписанию',outdoor:'На открытом воздухе',restricted:'Особые правила доступа',verify:'Условия уточняются'};
export const localPlaces=(catalog,scope)=>catalog.places.filter(p=>p.locality===scope.locality&&p.area===scope.area&&p.region===scope.region);
export const localityRoutes=(catalog,places)=>{const ids=new Set(places.map(p=>p.id));return catalog.routes.filter(r=>r.stops.some(id=>ids.has(id)));};
function listing(p,videoCounts){
 const c=p.cover;
 const thumb=c?'<div class="city-thumb"><img src="'+esc(c.thumb)+'" width="'+c.thumbWidth+'" alt="'+esc(c.alt)+'" loading="lazy" decoding="async"><small>Фото '+esc(c.author)+' · '+esc(c.year)+' · <a href="'+esc(c.source)+'" target="_blank" rel="noopener noreferrer">Оригинал</a> · <a href="'+esc(c.licenseUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(c.license)+'</a></small></div>':'';
 return '<li class="city-place" data-city-place="'+esc(p.id)+'">'+thumb+'<div class="city-place-copy"><h3><a href="'+esc(p.path)+'">'+esc(p.name)+'</a></h3><p class="city-meta">'+esc(access[p.access]??'Условия уточняются')+(p.address?' · '+esc(p.address):'')+'</p><p>'+esc(p.lead||p.intro)+'</p>'+guideVideoLink(p,videoCounts.get(p.id))+'</div></li>';
}
// Keep full catalog content in the HTML, but avoid long initial lists.
function categoryList(group, videoCounts) {
 const preview=group.places.length>8?4:group.places.length;
 const list=places=>'<ul class="city-place-list">'+places.map(p=>listing(p,videoCounts)).join('\n')+'</ul>';
 const remainder=group.places.slice(preview);
 return list(group.places.slice(0,preview))+(remainder.length?
  '<details class="city-more"><summary>Показать остальные места ('+remainder.length+')</summary>'+list(remainder)+'</details>':'');
}
function routeStatus(route) {
 return route.published===true?'Опубликованный маршрут':'План поездки · условия уточняются';
}
function insertLocalityOverview(page,overview) {
 const marker=/<!-- locality-overview:start -->[\s\S]*?<!-- locality-overview:end -->\n?/;
 const heading=/<div class="guide-heading">[\s\S]*?<\/div>/;
 const block='<!-- locality-overview:start -->\n'+overview+'\n<!-- locality-overview:end -->\n';
 if(marker.test(page))return page.replace(marker,()=>block);
 if(!heading.test(page))throw Error('Missing locality heading');
 return page.replace(heading,part=>part+'\n'+block);
}
export async function buildLocalityPages(catalog,videoCatalog={videos:[]},eventData={events:{},occurrences:[]}){
 const calendarRows=eventRows(eventData,catalog);
 const videoCounts=publishedPlaceVideoCounts(videoCatalog);
 for(const [slug,scope] of Object.entries(localityPages)){
  const path=new URL('../goroda/'+slug+'/index.html',import.meta.url);
  let page=await readFile(path,'utf8');
  const places=localPlaces(catalog,scope),ids=new Set(places.map(p=>p.id));
  if(!places.length)throw Error('Empty locality '+slug);
  // Preserve originally curated places outside the exact territory as separate nearby options.
  const marker=/<!-- locality-directory:start -->[\s\S]*?<!-- locality-directory:end -->/;
  const additions=page.match(/<!-- release-places:start -->[\s\S]*?<!-- release-places:end -->/);
  const addedIds=additions?[...additions[0].matchAll(/href="\/mesta\/([^/"]+)\/"/g)].map(m=>m[1]):[];
  if(additions)page=page.replace(additions[0],'');
  let extraIds;
  if(marker.test(page)){
    extraIds=[...page.matchAll(/data-locality-extra="([^"]+)"/g)].map(m=>m[1]);
  }else{
    const sections=[...page.matchAll(/<section class="guide-section" aria-labelledby="(?:list-[^"]+|[^"]+-places)">[\s\S]*?<\/section>/g)];
    if(!sections.length)throw Error('Missing old locality lists '+slug);
    extraIds=sections.flatMap(m=>[...m[0].matchAll(/href="\/mesta\/([^/"]+)\/"/g)].map(x=>x[1])).filter(id=>!ids.has(id));
    page=page.replace(sections[0][0],'<!-- locality-directory:start --><!-- locality-directory:end -->');
    for(const s of sections.slice(1))page=page.replace(s[0],'');
  }
  const extra=[...new Set([...extraIds,...addedIds])].map(id=>catalog.places.find(p=>p.id===id)).filter(p=>p&&!ids.has(p.id));
  const counts=Object.entries(labels).map(([key,label])=>({key,label,places:places.filter(p=>p.category===key)})).filter(g=>g.places.length);
  const routes=localityRoutes(catalog,places);
  const nav=places.filter(canNavigate).length,photos=places.filter(p=>p.cover).length;
  const withVideos=places.filter(p=>videoCounts.has(p.id));
  const localEvents=localityEventRows(calendarRows,scope);
  const eventBlock=renderLocalityEvents(localEvents);
  const overview='<section class="city-overview" aria-labelledby="city-overview-h"><h2 id="city-overview-h">Выберите, что вам интересно</h2><p>'+esc(scope.area)+' · '+esc(scope.region)+'</p><p class="city-note"><strong>Мест в каталоге: '+places.length+'</strong>'+(nav?' · Точек для навигатора: '+nav:'')+(photos?' · Мест с фото: '+photos:'')+'</p><nav class="city-category-nav" aria-label="Разделы путеводителя">'+counts.map(g=>'<a href="#list-'+g.key+'">'+g.label+' <span>'+g.places.length+'</span></a>').join('')+(routes.length?'<a href="#locality-routes-h">Маршруты</a>':'')+(withVideos.length?'<a href="#locality-videos-h">Видео</a>':'')+(eventBlock?'<a href="#locality-events-h">Афиша</a>':'')+'</nav><p class="city-note">Количество мест отражает текущий каталог, а не полный перечень объектов населённого пункта.</p></section>';
  const routesBlock=routes.length?'<section class="guide-section" aria-labelledby="locality-routes-h"><h2 id="locality-routes-h">Маршруты и планы поездок</h2><ul class="city-place-list">'+routes.map(r=>'<li class="city-place"><div class="city-place-copy"><h3><a href="'+esc(r.path)+'">'+esc(r.name)+'</a></h3><p class="city-meta">'+esc(routeStatus(r))+'</p><p>'+esc(r.summary)+'</p>'+guideVideoLink(r,videosFor('route',r.id,videoCatalog).length)+'</div></li>').join('')+'</ul></section>':'';
  const categories=counts.map(g=>'<section class="guide-section city-category" aria-labelledby="list-'+g.key+'"><h2 id="list-'+g.key+'">'+g.label+' <span class="city-section-count">'+g.places.length+'</span></h2>'+(g.key==='stay'?'<p class="city-note">Перед бронированием уточните условия. <a href="/sravnenie/">Сравнить варианты проживания</a></p>':'')+categoryList(g,videoCounts)+'</section>').join('\n');
  const videoBlock=withVideos.length?'<section class="guide-section" aria-labelledby="locality-videos-h"><h2 id="locality-videos-h">Места с видео</h2><p>Авторские видеоматериалы, непосредственно связанные с достопримечательностями этого населённого пункта.</p><ul>'+withVideos.map(p=>'<li><a href="'+esc(p.path+'#videos-h')+'">'+esc(p.name)+'</a> · '+videoCounts.get(p.id)+' видео</li>').join('')+'</ul><div class="guide-actions"><a class="button outline" href="/video/">Все видео путеводителя</a></div></section>':'';
  const additional=extra.length?'<section class="guide-section" aria-labelledby="city-extra-h"><h2 id="city-extra-h">Другие места в прежней подборке</h2><p>Эти объекты относятся к другим территориям. Проверьте расположение перед поездкой.</p><ul class="city-place-list">'+extra.map(p=>'<li class="city-place" data-locality-extra="'+esc(p.id)+'"><div class="city-place-copy"><h3><a href="'+esc(p.path)+'">'+esc(p.name)+'</a></h3><p>'+esc(p.locality)+' · '+esc(p.area)+' · '+esc(p.region)+'</p></div></li>').join('')+'</ul></section>':'';
  const help='<section class="city-overview city-help" aria-labelledby="city-help-h"><h2 id="city-help-h">Знаете это место?</h2><p>Поделитесь фотографиями и уточнениями. Помогите собрать живой путеводитель по вашему краю.</p><div class="guide-actions"><a class="button primary" href="/pomoch/">Предложить дополнение</a><a class="button outline" href="/pomoch/#photo-requests">Какие фото нужны</a></div></section>';
  page=page.replace(marker,()=> '<!-- locality-directory:start -->\n' +eventBlock+routesBlock+categories+videoBlock+additional+help+'\n<!-- locality-directory:end -->');
  page=insertLocalityOverview(page,overview);
  const eventScript='<script type="module" src="/events.js?v=event-core-3"></script>';
  if(eventBlock&&!page.includes(eventScript))page=page.replace('</head>',()=>eventScript+'\n</head>');
  if(!eventBlock)page=page.replace(eventScript+'\n','');
  await writeFile(path,page);
 }
}
