import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const page=await read('temy/nochleg/index.html');
for(const id of ['stay-choice-h','stay-before-booking-h']){
 assert.equal((page.match(new RegExp('id="'+id+'"','g'))??[]).length,1,id);
 assert(page.includes('aria-labelledby="'+id+'"'));
}
const choice=page.split('id="stay-choice-h"')[1].split('</section>')[0];
for(const type of ['hotel','guesthouse','base','camping']){
 assert(choice.includes('href="#stay-'+type+'"'));
 assert(page.includes('id="stay-'+type+'"'));
}
const booking=page.split('id="stay-before-booking-h"')[1].split('</section>')[0];
for(const path of ['/podborki/parking/','/podborki/food/','/mesta/hoper-reserve-camping/','/sravnenie/']){
 assert(booking.includes('href="'+path+'"'));
 assert((await read(path.slice(1)+'index.html')).includes('<h1'));
}
assert(booking.includes('href="/#planner"'));
console.log('Lodging guide: type anchors, booking checklist, comparison and relevant links.');
