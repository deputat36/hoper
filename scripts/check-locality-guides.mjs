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
 for(const r of localityRoutes(catalog,p))assert(html.includes('href="'+r.path+'"'),slug);
 for(const c of p.filter(x=>x.cover))assert(html.includes(c.cover.thumb),c.id);
 for(const id of [...html.matchAll(/data-locality-extra="([^"]+)"/g)].map(m=>m[1])){assert(catalog.places.some(p=>p.id===id)&&!ids.includes(id));extras++;}
 total+=ids.length;
}
console.log('Locality guides: '+Object.keys(pages).length+' pages, '+total+' exact locality places, '+extras+' separate legacy suggestions.');
