import assert from 'node:assert/strict';
import {parseVideoCsv,planVideoImport} from '../video-import.js';
const catalog={places:[{id:'p1'}],routes:[{id:'r1'}]};
const current={contributors:{'alisher-sharipov':{name:'Автор'}},playlists:[],videos:[{
  id:'custom-id',title:'Проверенный ролик',description:'Сохранить',source:'https://vkvideo.ru/video-1_2',
  contributorId:'alisher-sharipov',placeIds:['p1'],routeIds:['r1'],order:5,published:true
}]};
const before=JSON.stringify(current);
const result=planVideoImport('title,source\nДругое название,https://vk.com/video-1_2\nНовый ролик,https://vkvideo.ru/video-1_3',current,catalog);
assert.equal(result.skipped.length,1);
assert.deepEqual(result.next.videos[0],current.videos[0]);
assert.equal(result.added.length,1);
assert.equal(result.added[0].published,false);
assert.deepEqual(result.added[0].placeIds,[]);
assert.equal(JSON.stringify(current),before);
assert.deepEqual(result.next.playlists,current.playlists);
assert.equal(planVideoImport('title,source\nНовый ролик,https://vkvideo.ru/video-1_3',result.next,catalog).added.length,0);
const csv='\uFEFFtitle;source;description;place_ids;published\r\n"Ролик; с ""кавычками""";https://vkvideo.ru/video-1_4;"Первая строка\r\nВторая";p1;false';
assert.equal(parseVideoCsv(csv)[0].title,'Ролик; с "кавычками"');
assert.equal(parseVideoCsv(csv)[0].description,'Первая строка\r\nВторая');
assert.equal(planVideoImport(csv,current,catalog).added.length,1);
assert.throws(()=>planVideoImport('id,title,source\ncustom-id,Новый,https://vk.com/video-1_3',current,catalog),/другому видео/);
assert.throws(()=>planVideoImport('title,source\nА,https://vk.com/video-1_3\nБ,https://vkvideo.ru/video-1_3',current,catalog),/повтор/);
assert.throws(()=>planVideoImport('title,source,published,place_ids\nА,https://vk.com/video-1_3,true,p1',current,catalog),/allow-publish/);
assert.equal(planVideoImport('title,source,published,place_ids\nА,https://vk.com/video-1_3,true,p1',current,catalog,{allowPublish:true}).added[0].published,true);
assert.throws(()=>planVideoImport('title,source,published\nА,https://vk.com/video-1_3,yes',current,catalog),/true и false/);
assert.throws(()=>parseVideoCsv('title,source,unexpected\na,b,c'),/столбцы/);
assert.throws(()=>parseVideoCsv('title,source\nA,B,C'),/число полей/);
assert.throws(()=>parseVideoCsv('title,source\n"A"x,B'),/кавычка/);
assert.throws(()=>parseVideoCsv('title,source\n"A,B'),/кавычка/);
console.log('Safe video import: preview model, existing metadata, canonical duplicate IDs, Excel CSV, validation and explicit publishing passed.');
