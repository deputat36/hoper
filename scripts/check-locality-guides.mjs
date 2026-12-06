import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import pages from '../data/locality-pages.js';
import {localPlaces,localityRoutes} from './locality-guides.mjs';
let total=0,extras=0;
for(const [slug,scope] of Object.entries(pages)){
 const p=localPlaces(catalog,scope);
 const html=await readFile(new URL('../goroda/'+slug+'/index.html',import.meta.url),'utf8');
 const ids=[...html.matchAll(/data-city-place="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual([...ids].sort(),p.map(p=>p.id).sort(),slug);
 assert.equal(new Set(ids).size,ids.length,slug);
 assert.equal((html.match(/id="city-overview-h"/g)??[]).length,1,slug);
 assert(html.indexOf('<!-- locality-overview:start -->')<html.indexOf('<!-- locality-directory:start -->'),slug);
 const sections=[...html.matchAll(/<section class="guide-section city-category" aria-labelledby="list-([^"]+)">([\s\S]*?)<\/section>/g)];
 for(const [,category,body] of sections){
  const expected=p.filter(place=>place.category===category);
  const expanded=body.match(/<details class="city-more"><summary>Показать остальные места \((\d+)\)<\/summary>([\s\S]*?)<\/details>/);
  if(expected.length>8){
   assert(expanded,slug+': '+category);
   assert.equal(Number(expanded[1]),expected.length-4,slug);
   assert.equal((expanded[2].match(/data-city-place="/g)??[]).length,expected.length-4,slug);
   assert.equal((body.slice(0,expanded.index).match(/data-city-place="/g)??[]).length,4,slug);
  }else assert(!expanded,slug+': '+category);
 }
 for(const r of localityRoutes(catalog,p))assert(html.includes('href="'+r.path+'"'),slug);
 for(const c of p.filter(x=>x.cover))assert(html.includes(c.cover.thumb),c.id);
 for(const id of [...html.matchAll(/data-locality-extra="([^"]+)"/g)].map(m=>m[1])){assert(catalog.places.some(p=>p.id===id)&&!ids.includes(id));extras++;}
 total+=ids.length;
}
console.log('Locality guides: '+Object.keys(pages).length+' pages, '+total+' exact locality places, '+extras+' separate legacy suggestions.');
