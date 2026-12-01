import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import dataset from '../data/visit-readiness.js';
import {visitReadiness,evidenceAge} from '../trip-readiness.js';
const source=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const byId=new Map(catalog.places.map(p=>[p.id,p]));
for(const [id,rows] of Object.entries(dataset)){
  assert(byId.has(id),id);
  for(const row of rows){
    const original=source.places[id].facts[row.key],s=source.sources[original.source];
    assert.equal(row.text,original.text);assert.equal(row.source,original.source);
    assert.equal(row.url,s.url);assert.equal(row.checked,s.checked);
  }
}
const check=id=>visitReadiness(byId.get(id),dataset,{asOf:'2026-11-30'});
assert(check('varvarino-nature-museum').hasHours);
assert(check('varvarino-nature-museum').facts.some(f=>f.key==='hours'&&f.text.includes('12:00–13:00')));
assert(check('hoper-reserve').reasons.some(r=>r.includes('Особый режим')));
assert(check('hoper-ecosystems-tour').reasons.some(r=>r.includes('запись')));
assert(check('novohopersk-krymskaya-gorka').facts.some(f=>f.safetyHold===true&&f.source==='nav123-gorka-warning'));
assert(check('novohopersk-krymskaya-gorka').reasons.some(r=>r.includes('до подтверждения безопасности')));
assert(check('bsk-museum').reasons.some(r=>r.includes('не указан')));
assert.equal(evidenceAge('2026-01-01','2026-11-30'),'review');
assert.equal(evidenceAge('2026-11-29','2026-11-30'),'recorded');
assert.equal(evidenceAge('2027-01-01','2026-11-30'),'unknown');
assert.equal(evidenceAge('','2026-11-30'),'unknown');
console.log('Visit readiness: catalogue IDs, evidence fidelity, unknown hours, booking, restrictions and review dates passed.');
