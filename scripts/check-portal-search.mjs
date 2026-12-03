import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import rows from '../data/search-index.js';
import catalog from '../data/catalog.js';
import registry from '../data/entity-registry.js';
import videoData from '../data/videos.js';
import {preparePortalIndex,searchPortal} from '../search-portal-core.js';
import {patchAreaIds} from './search-index-model.mjs';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const now=Date.parse('2026-12-01T12:00:00+03:00'),index=preparePortalIndex(rows);
const find=(q,kind='',includeArchive=false)=>searchPortal(index,{q,kind,includeArchive,now}).rows;
assert.equal(find('Что посмотреть в Борисоглебске за полдня')[0]?.path,'/marshruty/borisoglebsk-center/');
assert.equal(find('Борисоглебск за полдня')[0]?.path,'/marshruty/borisoglebsk-center/');
assert(!searchPortal(index,{q:'Что посмотреть в Балашове за полдня',now}).guidance);
assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
assert.equal(new Set(rows.map(r=>r.path)).size,rows.length);
assert.equal(rows.filter(r=>r.id.startsWith('place-')).length,catalog.places.length);
assert.equal(rows.filter(r=>r.kind==='territory').length,registry.regions.length+registry.areas.length+registry.localities.length);
assert.equal(find('Тур де Хопёр','route')[0].path,'/mesta/tour-de-hoper/');
assert.equal(find('Тур де Хопёр','place')[0].path,'/mesta/tour-de-hoper/');
assert.equal(find('Борисоглебск','territory')[0].path,'/goroda/borisoglebsk/');
assert(find('Терновский район','territory').some(r=>r.path.startsWith('/territorii/#geo-area-')));
assert(find('Шарипов','author').some(r=>r.path==='/avtory/alisher-sharipov/'));
assert(find('бассейн','collection').some(r=>r.path==='/podborki/pool/'));
assert(find('плетение из эколозы','event').some(r=>r.path.includes('pletenie-iz-ekolozy')));
assert(!find('Царевна-лягушка','event').length);
assert(find('Царевна-лягушка','event',true).length===1);
assert(!find('','').length);
assert(!find('','unknown').length);
assert.deepEqual(new Set(find('','route').map(r=>r.id)),new Set(rows.filter(r=>r.kind==='route').map(r=>r.id)));
assert.deepEqual(new Set(find('','place').map(r=>r.id)),new Set(rows.filter(r=>r.kind==='place'||r.alsoPlace).map(r=>r.id)));
assert(find('','photo').length>0);
assert(find('','photo').every(r=>r.kind==='photo'));
assert.deepEqual(new Set(find('','event',true).map(r=>r.id)),new Set(rows.filter(r=>r.kind==='event').map(r=>r.id)));
assert(find('','event').length<find('','event',true).length);
assert(find('','event').every((r,i,a)=>i===0||Date.parse(a[i-1].start)<=Date.parse(r.start)));
for(const [q,paths] of [
 ['Где погулять зимой?', ['/podborki/parki-i-skvery/', '/temy/muzei/']],
 ['Что посмотреть за два часа', ['/podborki/borisoglebsk-po-puti/', '/marshruty/borisoglebsk-center/']],
 ['Куда сходить в Борисоглебске на 2–3 часа', ['/podborki/borisoglebsk-po-puti/', '/marshruty/borisoglebsk-center/']],
 ['Где поесть по дороге', ['/podborki/food/']],
 ['Куда сходить с детьми на 2–3 часа в Борисоглебске', ['/podborki/borisoglebsk-s-detmi/']],
 ['Борисоглебск с семьёй на 2 часа', ['/podborki/borisoglebsk-s-detmi/']],
]){
 const result=searchPortal(index,{q,now});
 assert(result.guidance,q);
 assert.deepEqual(result.rows.map(row=>row.path),paths,q);
}
assert(!searchPortal(index,{q:'Где поесть по дороге в Саратов',now}).guidance);
assert(!find('Где погулять зимой','event').length);
assert(!rows.some(r=>r.id.includes('playlist')));
assert(rows.filter(r=>r.kind==='video').every(r=>videoData.videos.some(v=>v.published&&r.id==='video-'+v.id)));
const geo=await read('territorii/index.html');
assert.equal(patchAreaIds(geo,registry),geo);
for(const row of rows){
 const path=row.path.split(/[?#]/)[0],page=await read(path.slice(1)+'index.html');
 if(row.path.includes('#'))assert(page.includes('id="'+row.path.split('#')[1]+'"'),row.id);
}
assert(!(await read('sitemap.xml')).includes('/poisk/'));
const searchPage=await read('poisk/index.html');
assert(searchPage.includes('noindex,follow'));
const sections=searchPage.match(/<section class="guide-section" aria-labelledby="portal-sections-h">([\s\S]*?)<\/section>/)?.[1];
assert(sections,'Missing static section navigation');
for(const href of ['/mesta/','/marshruty/','/territorii/','/afisha/','/podborki/','/avtory/','/video/','/lyudi/','/istoriya/','/stati/','/media-library/','/uslugi/#operators-h','/uslugi/'])assert(sections.includes('href="'+href+'"'),href);
assert((await read('uslugi/index.html')).includes('id="operators-h"'));
assert.match(searchPage,/<form id="portal-search-form"[^>]* hidden>/);
assert(!searchPage.includes('Поиск загружается'));

 // Calendar intent: deterministic Moscow time, explicit event intent only.
 const cal=(q,at='2026-12-03T12:25:00+03:00',opts={})=>searchPortal(index,{q,now:Date.parse(at),...opts});
 const target='event-ivanovka-russian-classics-2026-2026-12-05';
 assert(cal('Афиша на выходные').rows.some(r=>r.id===target));
 assert.deepEqual(cal('Афиша на выходные').calendarDates,['2026-12-05','2026-12-06']);
 assert(cal('Афиша на 5 декабря').rows.some(r=>r.id===target));
 assert.deepEqual(cal('Афиша на 5 декабря 2026').rows,cal('Афиша на 5 декабря').rows);
 assert.deepEqual(cal('Мероприятия завтра').calendarDates,['2026-12-04']);
 assert.deepEqual(cal('Афиша сегодня','2026-12-03T21:15:00Z').calendarDates,['2026-12-04']);
 assert.deepEqual(cal('Афиша завтра','2026-12-31T12:00:00+03:00').calendarDates,['2027-01-01']);
 assert.deepEqual(cal('Афиша на выходные','2026-12-06T21:30:00Z').calendarDates,['2026-12-12','2026-12-13']);
 assert(cal('Афиша на 13 декабря').rows.some(r=>r.id.includes('ivanovka-ermakov-75')));
 for(const q of ['Афиша на 31 февраля','Афиша на 29 февраля 2027']){
  assert.equal(cal(q).rows.length,0);assert.match(cal(q).guidance,/Такой календарной даты нет/);
 }
 assert.deepEqual(cal('Афиша на 29 февраля 2028').calendarDates,['2028-02-29']);
 assert.equal(cal('Афиша на 28 ноября').rows.length,0);
 assert(cal('Афиша на 28 ноября',undefined,{includeArchive:true}).rows.some(r=>r.id.includes('tsarevna-lyagushka')));
 assert(!cal('Афиша на выходные',undefined,{kind:'place'}).calendarDates);
 assert(!cal('Куда сходить с детьми на выходных').calendarDates);
 const fixtureBase={kind:'event',name:'Тест',path:'/afisha/#test',start:'2026-12-04T23:00:00+03:00',end:'2026-12-05T01:00:00+03:00',status:'scheduled'};
 const fixtures=preparePortalIndex([{...fixtureBase,id:'overnight'}, {...fixtureBase,id:'midnight',end:'2026-12-05T00:00:00+03:00'},{...fixtureBase,id:'cancelled',status:'cancelled'},{...fixtureBase,id:'postponed',status:'postponed'}]);
 assert.deepEqual(searchPortal(fixtures,{q:'Афиша на 5 декабря',now:Date.parse('2026-12-03T12:00:00+03:00'),includeArchive:true}).rows.map(r=>r.id),['overnight']);

console.log('Portal search: '+rows.length+' unique entries, route roles, locality anchors, archives, guide and author search, public-only media and valid destinations.');
