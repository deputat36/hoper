import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const page=await read('podborki/borisoglebsk-s-detmi/index.html');
assert(page.includes('id="family-short-trip"'));
assert(page.includes('id="family-ready-h"'));
assert(page.includes('aria-labelledby="family-ready-h"'));
assert(page.includes('href="/?trip=bsk-museum%2Cbsk-city-park&amp;move=pd#planner"'));
const city=await read('goroda/borisoglebsk/index.html');
const eventUrl=city.match(/href="(\/afisha\/\?scope=[^"]+)"/)?.[1];
assert(eventUrl && page.includes('href="'+eventUrl+'"'),'Family guide should link to the same locality event scope');
for(const slug of ['bsk-family-art','bsk-childrens-library-tretyakov','bsk-drama']){
 assert(page.includes('href="/mesta/'+slug+'/"'));
 assert((await read('mesta/'+slug+'/index.html')).includes('<h1'));
}
for(const slug of ['parking','food'])assert(page.includes('href="/podborki/'+slug+'/"'));
console.log('Family guide: existing short trip, practical options and locality calendar links.');
