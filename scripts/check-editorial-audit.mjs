import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import catalog from '../data/catalog.js';
import {canNavigate} from '../trip.js';
import {placeType} from './place-types.mjs';
const script=fileURLToPath(new URL('./audit-editorial.mjs',import.meta.url));
const run=()=>execFileSync(process.execPath,[script,'--as-of','2026-11-30'],{encoding:'utf8',maxBuffer:8*1024*1024});
const raw=run(),report=JSON.parse(raw);
assert.equal(raw,run(),'Audit output must be reproducible for fixed date');
assert.equal(report.totals.places,catalog.places.length);
assert.equal(report.totals.photos,catalog.places.filter(p=>p.cover).length);
assert.equal(report.totals.navigable,catalog.places.filter(canNavigate).length);
const indexed=new Map(report.places.map(p=>[p.id,p]));
assert.equal(indexed.size,catalog.places.length);
for(const p of catalog.places){
  const row=indexed.get(p.id);
  assert(row,'Missing audit entry '+p.id);
  assert.equal(row.category,p.category);
  assert.equal(row.tasks.includes('obtain_documentary_photo'),!p.cover);
  assert.deepEqual(row.missingEditorialFields.map(f=>f.key),placeType(p).priorities.filter(k=>!row.editorialFields.includes(k)));
  if(p.access==='restricted')assert(!row.tasks.includes('verify_entrance_or_approach'));
}
console.log('Editorial audit: '+report.totals.places+' places, reproducible output and research tasks verified.');
