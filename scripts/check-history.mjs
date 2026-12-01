import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import search from '../data/search-index.js';
import {historicalRows,historicalSearchRows} from './history-core.mjs';
import {renderHistoryDirectory,patchHistoricalPeople,renderPersonPage,patchHistorySitemap} from './history-pages.mjs';
import {preparePortalIndex,searchPortal} from '../search-portal-core.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const data=JSON.parse(await read('data/historical-people.json')),visits=JSON.parse(await read('data/place-visits.json'));
const rows=historicalRows(data,catalog,visits),page=await read('lyudi/index.html');
assert.equal(renderHistoryDirectory(page,rows),page);
for(const p of rows){assert(page.includes('id="'+p.id+'"'));for(const l of p.links){const card=await read(l.place.path.slice(1)+'index.html');assert(card.includes('href="'+p.path+'"'));assert.equal(patchHistoricalPeople(card,l.placeId,rows),card);}}
assert.deepEqual(search.filter(r=>r.kind==='person'),historicalSearchRows(rows).sort((a,b)=>a.id.localeCompare(b.id,'en')));
assert(searchPortal(preparePortalIndex(search),{q:'Алексей Пешков',kind:'person'}).rows.some(p=>p.id==='person-gorky'));
const bad=structuredClone(data);bad.people[0].links[0].fact='__missing__';assert.throws(()=>historicalRows(bad,catalog,visits),/Invalid historical connection/);
console.log('Historical people: '+rows.length+' entries, '+rows.reduce((n,p)=>n+p.links.length,0)+' source-backed connections.');

const direct=structuredClone(data);const person=direct.people.find(p=>p.links.some(l=>l.evidence));person.links.find(l=>l.evidence).evidence.source='__missing__';assert.throws(()=>historicalRows(direct,catalog,visits),/Invalid historical connection/);
const both=structuredClone(data);both.people[0].links[0].evidence={source:'release77-gorky-baggage',text:'duplicate'};assert.throws(()=>historicalRows(both,catalog,visits),/Invalid historical connection/);
assert.equal(searchPortal(preparePortalIndex(search),{q:'Пастернак',kind:'person'}).rows[0].id,'person-pasternak');

const sitemap=await read('sitemap.xml');assert.equal(patchHistorySitemap(sitemap,rows),sitemap);
for(const p of rows){const html=await read(p.path.slice(1)+'index.html');assert.equal(renderPersonPage(page,p),html);assert(html.includes('id="'+p.id+'"'));assert(page.includes('href="'+p.path+'"'));assert(sitemap.includes(p.path+'</loc>'));assert(html.includes('"@type":"Person"'));for(const l of p.links)assert(html.includes('href="'+l.place.path+'"'));}

const volkonsky=rows.find(p=>p.id==='person-volkonsky');
assert.equal(volkonsky.name,'Сергей Михайлович Волконский');
assert.equal(volkonsky.role,'Театральный деятель и литератор');
assert(!volkonsky.aliases.includes('С. Г. Волконский'));
