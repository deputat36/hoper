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
assert((await read('poisk/index.html')).includes('noindex,follow'));
console.log('Portal search: '+rows.length+' unique entries, route roles, locality anchors, archives, guide and author search, public-only media and valid destinations.');
