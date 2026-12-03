import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {validateEvents,eventRows,isUpcoming,eventDateLabel,occursOnLocalDate} from '../event-core.js';
import {patchCalendar,patchVenueEvents,localityEventRows,renderLocalityEvents,eventScope} from './event-pages.mjs';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const data=JSON.parse(await read('data/events.json'));
assert.equal(validateEvents(data,catalog),data.occurrences.length);
const rows=eventRows(data,catalog);
const calendar=await read('afisha/index.html');
assert.equal(patchCalendar(calendar,rows),calendar);
assert(calendar.includes('<p id="afisha-empty" hidden></p>'));
assert.match(calendar,/<noscript><p>Здесь собраны опубликованные даты, в том числе прошедшие\./);
const schema=JSON.parse(calendar.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
assert.equal(schema['@graph'].length,rows.length);
for(const row of rows){
 assert.equal((calendar.match(new RegExp('id="'+row.id+'"','g'))??[]).length,1);
 assert(calendar.includes('href="'+row.venue.path+'"'));
 assert(calendar.includes('href="'+row.source.url+'"'));
 assert(schema['@graph'].some(n=>n.url.endsWith('#'+row.id)&&n.startDate===row.start));
}
for(const venue of new Set(rows.map(r=>r.venueId))){
 const page=await read('mesta/'+venue+'/index.html');
 const own=eventRows(data,catalog,venue);
 assert.equal(patchVenueEvents(page,own),page);
 for(const row of rows)assert.equal(page.includes('href="/afisha/#'+row.id+'"'),row.venueId===venue);
 const removed=patchVenueEvents(page,[]);
 assert(!removed.includes('data-event-preview')&&!removed.includes('/events.js?v=event-core-3'));
}
const duplicate=structuredClone(data);duplicate.occurrences.push({...rows[0],id:'duplicate-test'});
assert.throws(()=>validateEvents(duplicate,catalog),/Duplicate occurrence/);
for(const mutation of [
 s=>s.venueId='missing-venue',s=>s.eventId='missing-event',s=>s.start='2026-02-30T12:00:00+03:00',s=>s.end='2020-01-01T12:00:00+03:00',s=>s.source.url='javascript:alert(1)',s=>s.status='unknown'
]){
 const invalid=structuredClone(data);mutation(invalid.occurrences[0]);assert.throws(()=>validateEvents(invalid,catalog),/Invalid occurrence/);
}
const scope={region:'Воронежская область',area:'Борисоглебский городской округ',locality:'Борисоглебск'};
const cityRows=localityEventRows(rows,scope);
assert(cityRows.length>0);
assert.equal(localityEventRows(rows,{...scope,area:'Другой район'}).length,0);
const cityPage=await read('goroda/borisoglebsk/index.html');
assert(cityPage.includes(renderLocalityEvents(cityRows)));
assert(cityPage.includes('href="#locality-events-h"'));
assert(calendar.includes('id="event-filter-date" name="date" type="date"'));
assert(calendar.includes('id="event-filter-venue"'));
assert(calendar.includes('id="event-filter-scope"'));
assert(calendar.includes('id="event-filter-kind"'));
assert(calendar.includes('data-event-venue="bsk-drama"'));
assert((await read('mesta/bsk-drama/index.html')).includes('/afisha/?venue=bsk-drama#afisha-calendar'));
assert.equal(renderLocalityEvents([]),'');
const sample={status:'scheduled',start:'2026-12-01T12:00:00+03:00',end:null};
const now=Date.parse(sample.start);
assert(isUpcoming(sample,now-1));
assert(!isUpcoming(sample,now));
assert(isUpcoming({...sample,end:'2026-12-01T13:00:00+03:00'},now));
assert(!isUpcoming({...sample,status:'cancelled'},now-1));
assert(!isUpcoming({...sample,status:'postponed'},now-1));
assert.equal(eventDateLabel(sample.start),'1 декабря 2026, 12:00');
const late={...sample,start:'2026-12-01T23:00:00+03:00',end:'2026-12-02T01:00:00+03:00'};
assert(occursOnLocalDate(sample,'2026-12-01'));
assert(!occursOnLocalDate(sample,'2026-11-30'));
assert(!occursOnLocalDate(sample,'2026-02-30'));
assert(occursOnLocalDate(late,'2026-12-02'));
assert(!occursOnLocalDate({...late,end:'2026-12-02T00:00:00+03:00'},'2026-12-02'));
console.log('Events: '+Object.keys(data.events).length+' series, '+rows.length+' occurrences, '+new Set(rows.map(r=>r.venueId)).size+' venues; source, status, date, archive, schema and backlink checks passed.');
