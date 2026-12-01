import assert from 'node:assert/strict';
import catalog from '../data/catalog.js';
import videoCatalog from '../data/videos.js';
import {parseVkVideoSource,validateVideoCatalog,renderVideoSection,videosFor} from '../vk-videos.js';

const exported='<iframe src="https://vkvideo.ru/video_ext.php?oid=-139157852&amp;id=456239750&amp;hash=d79c769f2d5d3f53&amp;hd=3" width="1280" height="720" allowfullscreen></iframe>';
const parsed=parseVkVideoSource(exported);
assert.equal(parsed.oid,'-139157852');
assert.equal(parsed.id,'456239750');
assert.equal(parsed.hash,'d79c769f2d5d3f53');
assert.equal(parsed.hd,'3');
assert.equal(parsed.embedUrl,'https://vkvideo.ru/video_ext.php?oid=-139157852&id=456239750&hash=d79c769f2d5d3f53&hd=3');
assert.equal(parseVkVideoSource('https://vk.com/video-139157852_456239750').watchUrl,'https://vk.com/video-139157852_456239750');
assert.equal(parseVkVideoSource('https://vk.com/video?z=video-139157852_456239750%2Fabc').id,'456239750');
assert.throws(()=>parseVkVideoSource('https://evil.example/video_ext.php?oid=-1&id=2'));
assert.throws(()=>parseVkVideoSource('javascript:alert(1)'));
assert.throws(()=>parseVkVideoSource('https://vk.com/clip-123_456'),/клипы пока не поддерживаются/i);
assert.throws(()=>parseVkVideoSource('https://vk.com/video_ext.php?oid=0&id=2'));
assert.throws(()=>parseVkVideoSource('https://vk.com/video_ext.php?oid=-1&id=0'));

const report=validateVideoCatalog(videoCatalog,catalog.places,catalog.routes);
assert.equal(report.published,videoCatalog.videos.filter(v=>v.published===true).length);
const place=catalog.places.find(p=>p.id==='bsk-museum');
const route=catalog.routes.find(r=>r.id==='borisoglebsk-center');
const fixture={contributors:{author:{name:'Алишер Шарипов'}},videos:[{
  id:'alisher-test-001',title:'Путешествие по Борисоглебску',description:'Видео о городе и его истории.',
  source:exported,contributorId:'author',placeIds:['bsk-museum','bsk-gallery'],
  routeIds:['borisoglebsk-center'],order:1,published:true
}]};
assert.equal(validateVideoCatalog(fixture,catalog.places,catalog.routes).published,1);
assert.equal(videosFor('place',place.id,fixture).length,1);
assert.equal(videosFor('route',route.id,fixture).length,1);
assert(renderVideoSection('place',place.id,fixture).includes('Видео о месте'));
assert(renderVideoSection('route',route.id,fixture).includes('Видео по маршруту'));
assert(renderVideoSection('place','bsk-gallery',fixture).includes('Алишер Шарипов'));
assert.equal(renderVideoSection('place','bsk-drama',fixture),'');
const linkOnly={...fixture,videos:[{...fixture.videos[0],externalOnly:true,durationSeconds:4309}]};
assert.equal(validateVideoCatalog(linkOnly,catalog.places,catalog.routes).published,1);
const linkHtml=renderVideoSection('place',place.id,linkOnly);
assert.match(linkHtml,/1:11:49/);
assert(linkHtml.includes('https://vkvideo.ru/video-139157852_456239750'));
assert.doesNotMatch(linkHtml,/data-vk-video-play|video_ext.php|<iframe/);
assert.match(renderVideoSection('place',place.id,fixture),/data-vk-video-play/);
assert.throws(()=>validateVideoCatalog({...linkOnly,videos:[{...linkOnly.videos[0],durationSeconds:-1}]},catalog.places,catalog.routes),/durationSeconds/);
const escaped={...fixture,videos:[{...fixture.videos[0],title:'<img src=x onerror=alert(1)>'}]};
assert(!renderVideoSection('place',place.id,escaped).includes('<img src=x'));
assert.throws(()=>validateVideoCatalog({...fixture,videos:[...fixture.videos,{...fixture.videos[0]}]},catalog.places,catalog.routes),/ID видео/);
assert.throws(()=>validateVideoCatalog({...fixture,videos:[{...fixture.videos[0],placeIds:['not-a-place']}]},catalog.places,catalog.routes),/неизвестный ID место/);
assert.throws(()=>validateVideoCatalog({...fixture,videos:[{...fixture.videos[0],source:'https://evil.example/video_ext.php?oid=-1&id=2'}]},catalog.places,catalog.routes));
const draft={...fixture,videos:[{...fixture.videos[0],published:false,placeIds:[],routeIds:[]}]};
assert.equal(validateVideoCatalog(draft,catalog.places,catalog.routes).published,0);
assert.equal(renderVideoSection('place',place.id,draft),'');
assert.throws(()=>validateVideoCatalog({...draft,videos:[{...draft.videos[0],published:true}]},catalog.places,catalog.routes),/привяжите видео/);
const playlist={id:'test-playlist',contributorId:'author',url:'https://vkvideo.ru/video/playlist/-201963958_12',receivedAt:'2026-11-30',accessStatus:'pending-review'};
assert.equal(validateVideoCatalog({...draft,playlists:[playlist]},catalog.places,catalog.routes).videos,1);
assert.throws(()=>validateVideoCatalog({...draft,playlists:[{...playlist,url:'https://evil.example/video/playlist/-201963958_12'}]},catalog.places,catalog.routes),/официальная ссылка|официальную ссылку/);
assert.throws(()=>validateVideoCatalog({...draft,playlists:[playlist,{...playlist,id:'another-playlist'}]},catalog.places,catalog.routes),/уже существует/);
assert.throws(()=>parseVkVideoSource(playlist.url));
console.log('VK video tests: export iframe parsing, direct links, domain allowlist, IDs, attribution, multi-place/route links, draft visibility and HTML escaping passed.');
