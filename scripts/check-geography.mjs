import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import searchIndex from '../data/search-index.js';
import {districtGuidePath} from './inzhavinsky-guide.mjs';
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

const regionSlugs={'Воронежская область':'voronezhskaya-oblast','Тамбовская область':'tambovskaya-oblast','Саратовская область':'saratovskaya-oblast','Волгоградская область':'volgogradskaya-oblast'};
for(const [region,slug] of Object.entries(regionSlugs)){
 const html=await read('territorii/'+slug+'/index.html');
 const choices=html.match(/<section class="region-choices" aria-labelledby="region-choices-h">[\s\S]*?<\/section>/)?.[0];
 assert(choices,region);
 assert.equal((html.match(/id="region-choices-h"/g)??[]).length,1,region);
 const localities=groups.filter(g=>g.region===region);
 assert.equal((choices.match(/<details class="region-choice">/g)??[]).length,new Set(localities.map(g=>g.area)).size,region);
 for(const g of localities)assert(choices.includes('href="'+(g.guide??('/territorii/#'+g.anchor))+'"'),g.locality);
 for(const [,id] of choices.matchAll(/href="#([^"]+)"/g))assert(html.includes('id="'+id+'"'),id);
}

const districtPlaces = groups.filter(g => districtGuidePath(g.region,g.area)).flatMap(g => g.places);
const districtPath = '/territorii/inzhavinskiy-okrug/';
const district = await read(districtPath.slice(1)+'index.html');
const districtLinks = [...district.matchAll(/href="(\/(?:mesta|marshruty)\/[a-z0-9-]+\/)"/g)].map(match=>match[1]);
const districtRoutes = catalog.routes.filter(route=>route.published && route.stops.every(id=>districtPlaces.some(place=>place.id===id)));
assert(districtPlaces.length > 0);
assert.deepEqual(districtLinks.sort(), [...districtPlaces,...districtRoutes].map(row=>row.path).sort());
for (const row of [...districtPlaces,...districtRoutes]) {
 assert((await read(row.path.slice(1)+'index.html')).includes('href="'+districtPath+'"'), row.id);
}
assert.equal((district.match(/Особые правила доступа/g)??[]).length,districtPlaces.filter(place=>place.access==='restricted').length);
assert(!district.includes('data-plan-toggle'));
const canonical = district.match(/<link rel="canonical" href="([^"]+)"/)[1];
assert.equal(new URL(canonical).pathname,districtPath);
assert.equal((await read('sitemap.xml')).split('<loc>'+canonical+'</loc>').length,2);
assert(page.includes('href="'+districtPath+'"'));
assert((await read('territorii/tambovskaya-oblast/index.html')).includes('href="'+districtPath+'"'));
assert.equal(searchIndex.filter(row=>row.kind==='territory' && row.path===districtPath).length,1);
console.log('Geography: '+groups.length+' territory groups, '+ids.length+' places, '+groups.filter(g=>g.guide).length+' locality mini-guides.');
