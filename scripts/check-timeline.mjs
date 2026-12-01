import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import search from '../data/search-index.js';
import {timelineRows,timelineSearchRows,dateLabel} from './timeline-core.mjs';
import {renderTimeline,patchPlaceTimeline} from './timeline-pages.mjs';
import {preparePortalIndex,searchPortal} from '../search-portal-core.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const data=JSON.parse(await read('data/historical-timeline.json')),visits=JSON.parse(await read('data/place-visits.json'));
const rows=timelineRows(data,catalog,visits),page=await read('istoriya/index.html');
assert.equal(renderTimeline(page,rows),page);
for(const e of rows){const card=await read(e.place.path.slice(1)+'index.html');assert(card.includes('href="'+e.path+'"'));assert.equal(patchPlaceTimeline(card,e.placeId,rows),card);assert(page.includes('id="'+e.id+'"'));}
assert.deepEqual(search.filter(r=>r.kind==='history'),timelineSearchRows(rows).sort((a,b)=>a.id.localeCompare(b.id,'en')));
assert(searchPortal(preparePortalIndex(search),{q:'1888',kind:'history'}).rows.some(e=>e.id==='hist-gorky-1888'));
const bad=structuredClone(data);bad.events[0].year=1704;assert.throws(()=>timelineRows(bad,catalog,visits),/missing from evidence/);
const badDate=structuredClone(data);badDate.events.find(e=>e.precision==='day').date='1964-11-31';assert.throws(()=>timelineRows(badDate,catalog,visits),/Invalid timeline date/);
assert(dateLabel(rows.find(e=>e.precision==='decade')).includes('1880-е'));
assert((await read('sitemap.xml')).includes('/istoriya/</loc>'));
console.log('Historical timeline: '+rows.length+' source-backed entries.');
