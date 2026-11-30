import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {geographicDirectory,localityDirectoryUrl} from './geographic-guides.mjs';
const groups=geographicDirectory(catalog);
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const page=await read('territorii/index.html');
const ids=[...page.matchAll(/data-geo-place="([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual(ids.sort(),catalog.places.map(p=>p.id).sort());
const categories=new Map([...page.matchAll(/<li data-geo-category="([^"]+)"><a data-geo-place="([^"]+)"/g)].map(m=>[m[2],m[1]]));
assert.equal(categories.size,catalog.places.length);
for(const p of catalog.places)assert.equal(categories.get(p.id),p.category,'Category mismatch '+p.id);
assert.equal(new Set(groups.map(g=>g.anchor)).size,groups.length);
for(const g of groups){
 assert(page.includes('id="'+g.anchor+'"'));
 if(g.guide)assert(page.includes('href="'+g.guide+'"'));
 for(const p of g.places)assert((await read(p.path.slice(1)+'index.html')).includes('href="'+localityDirectoryUrl(p)+'"'));
}
assert((await read('sitemap.xml')).includes('/territorii/</loc>'));
console.log('Geography: '+groups.length+' territory groups, '+ids.length+' places, '+groups.filter(g=>g.guide).length+' locality mini-guides.');
