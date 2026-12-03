import assert from 'node:assert/strict';
import catalog from '../data/catalog.js';
import rows from '../data/search-index.js';
import {prepareSearch,queryTerms,searchPlaces,matchesWord} from '../search.js';
import {preparePortalIndex,searchPortal} from '../search-portal-core.js';
const now=Date.parse('2026-12-03T14:30:00+03:00'),index=preparePortalIndex(rows);
const find=(q,kind='')=>searchPortal(index,{q,kind,now});
assert(!matchesWord('кафедральный','кафе'));
assert(matchesWord('кафе','кафе'));
assert.deepEqual(queryTerms('гостиница'),queryTerms('гостиницы'));
const places=catalog.places.map(p=>prepareSearch(p,''));
assert(!searchPlaces(places,queryTerms('кафе')).matches.some(x=>x.place.id==='bsk-sign-cathedral'));
assert(!find('Кафе Борисоглебска').rows.some(r=>r.id==='place-bsk-sign-cathedral'));
assert(find('Кафедральный собор').rows.some(r=>r.id==='place-bsk-sign-cathedral'));
assert(find('Гостиницы Балашова').rows.length);
assert(find('Гостиницы Балашова').rows.every(r=>r.kind==='place'&&r.lodgingType&&r.context.startsWith('Балашов ·')));
assert(find('Бывшая гостиница Метрополь').rows.some(r=>r.id==='place-balashov-metropol'));
for(const q of ['Где остановиться в Борисоглебске','Гостиницы в Борисоглебске']){
 const r=find(q);assert(r.rows.length&&r.guidance);assert(r.rows.every(x=>x.lodgingType&&x.context.startsWith('Борисоглебск ·')),q);
}
for(const [q,path] of [['Где погулять зимой в Борисоглебске','/podborki/parki-i-skvery/'],['Куда сходить с детьми на выходных','/podborki/borisoglebsk-s-detmi/'],['Куда сходить с детьми на выходные','/podborki/borisoglebsk-s-detmi/'],['Где поесть в Борисоглебске','/podborki/food/'],['Что посмотреть за 3 часа в Борисоглебске','/podborki/borisoglebsk-po-puti/'],['Где купаться','/podborki/pool/']]){
 const r=find(q);assert(r.guidance&&r.rows.some(x=>x.path===path),q);
}
assert(!find('Где поесть в Саратове').guidance);
assert(!find('Где остановиться в Борисоглебске','event').guidance);
assert(find('Афиша на выходные').calendarDates.length===2);
assert(find('Хопёрский заповедник').rows[0].id==='place-hoper-reserve');
console.log('Search language: shared exact tokens, hotel morphology, local lodging, explicit guide intents and calendar regression passed.');
