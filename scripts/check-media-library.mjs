import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import videos from '../data/videos.js';
import index from '../data/search-index.js';
import {parseVkVideoSource,validateVideoCatalog} from '../vk-videos.js';
import {mediaRows,photoSearchRows} from './media-core.mjs';
import {renderMediaLibrary,patchMediaLink,patchPhotoGallery} from './media-pages.mjs';
import {preparePortalIndex,searchPortal} from '../search-portal-core.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
validateVideoCatalog(videos,catalog.places,catalog.routes);
const media=mediaRows(catalog,videos,parseVkVideoSource),page=await read('media-library/index.html');
assert.equal(renderMediaLibrary(page,media),page);
for(const m of media.photos){
 const c=m.cover;await access(new URL('..'+c.src,import.meta.url));await access(new URL('..'+c.thumb,import.meta.url));
 assert(page.includes('id="'+m.id+'"'));if(c.rightsMode==='author_permission'){assert(page.includes('С разрешения автора'));assert.equal(c.licenseUrl,null);}else{assert(page.includes(c.licenseUrl));assert(page.includes(c.source));}
 for(const p of m.places){const html=await read(p.path.slice(1)+'index.html');assert(html.includes(m.path));assert.equal(patchMediaLink(html,p.id,media),html);assert.equal(patchPhotoGallery(html,p.id,media),html);}
}
for(const row of photoSearchRows(media))assert.deepEqual(index.find(x=>x.id===row.id),row);
assert(searchPortal(preparePortalIndex(index),{q:'Фасад Дома Полякова',kind:'photo'}).rows.some(x=>x.id==='media-photo-bsk-gallery-polyakov'));
const p=catalog.places.find(p=>p.cover);
const copy={...p,id:'fixture-place',path:'/mesta/fixture-place/',gallery:[],cover:{...p.cover,caption:'Другая подпись'}};
const duplicate=mediaRows({...catalog,places:[...catalog.places,copy]},videos,parseVkVideoSource);
assert.equal(duplicate.photos.length,media.photos.length);
assert.equal(duplicate.photos.find(x=>x.cover.asset===p.cover.asset).places.length,media.photos.find(x=>x.cover.asset===p.cover.asset).places.length+1);
for(const change of [c=>c.author='',c=>c.licenseUrl='https://example.com/',c=>c.src='/bad.webp']){
 const broken=structuredClone(catalog);change(broken.places.find(p=>p.cover).cover);assert.throws(()=>mediaRows(broken,videos,parseVkVideoSource),/Media:/);
}
const by4=structuredClone(catalog);
const by4Cover=by4.places.find(p=>p.cover).cover;
by4Cover.license='CC BY 4.0';
by4Cover.licenseUrl='https://creativecommons.org/licenses/by/4.0/';
assert(mediaRows(by4,videos,parseVkVideoSource).photos.some(m=>m.rights.license==='CC BY 4.0'));
by4Cover.licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/';
assert.throws(()=>mediaRows(by4,videos,parseVkVideoSource),/Media:/);
const fixture={...videos,videos:[{id:'fixture-video',title:'Тестовый ролик',contributorId:'alisher-sharipov',source:'https://vkvideo.ru/video-201963958_123456789',placeIds:[p.id],routeIds:[],published:true,order:1},{id:'draft-video',title:'Черновик',contributorId:'alisher-sharipov',source:'https://vkvideo.ru/video-201963958_123456790',placeIds:[p.id],routeIds:[],published:false,order:2}]};
validateVideoCatalog(fixture,catalog.places,catalog.routes);
const withVideo=mediaRows(catalog,fixture,parseVkVideoSource);
assert.equal(withVideo.videos.length,1);assert.equal(withVideo.videos[0].rights.mode,'external_embed');assert.equal(withVideo.videos[0].rights.license,null);
assert(renderMediaLibrary(page,withVideo).includes('media-video-fixture-video'));
assert(!renderMediaLibrary(page,withVideo).includes('media-video-draft-video'));
assert((await read('sitemap.xml')).includes('/media-library/'));
console.log('Media library: '+media.photos.length+' photos, '+media.videos.length+' published videos; rights, links, duplicate assets, file existence and draft exclusion verified.');
