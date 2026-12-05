import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {editorRows,prepareFactChange,buildFactPatch} from '../editor-core.js';
const visits=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const base='8b65dc52da96d7af4273cbc42b8e7501689f4501',today='2026-11-29';
const args={catalog,visits,id:'bsk-museum',field:'exhibition',text:'Тестовая формулировка — не публиковать',sourceId:'artefact',reviewed:true,today};
const first=prepareFactChange(args);
const second=prepareFactChange({...args,field:'hours',text:'Тестовый режим — не публиковать',sourceId:'test-source',source:{label:'Тестовый источник',url:'https://example.test/',checked:today}});
const patch=buildFactPatch(base,[first,second],visits);
assert.equal(editorRows(catalog,visits).length,catalog.places.length);
assert.equal(patch.update.length,1);
assert.deepEqual(patch.update[0].previous_facts.exhibition,visits.places['bsk-museum'].facts.exhibition);
const priorHours=visits.places['bsk-museum'].facts.hours;
if(priorHours) assert.deepEqual(patch.update[0].previous_facts.hours,priorHours);
else assert(!Object.hasOwn(patch.update[0].previous_facts,'hours'));
// Independently exercise creation even when the real museum has hours.
const withoutHours=structuredClone(visits);
delete withoutHours.places['bsk-museum'].facts.hours;
const freshHours=prepareFactChange({...args,visits:withoutHours,field:'hours',text:'Тестовый режим — не публиковать',sourceId:'test-source',source:{label:'Тестовый источник',url:'https://example.test/',checked:today}});
const freshPatch=buildFactPatch(base,[freshHours],withoutHours);
assert(!Object.hasOwn(freshPatch.update[0].previous_facts??{},'hours'));
assert.equal(Object.keys(patch.sources).length,2);
assert.equal(patch.create.length,0);
for(const reject of [
()=>prepareFactChange({...args,reviewed:false}),
()=>prepareFactChange({...args,field:'nonexistent'}),
()=>prepareFactChange({...args,id:'kalinino-solnechny',field:'facilities'}),
()=>prepareFactChange({...args,source:{label:'other',url:'https://example.test/',checked:today}}),
()=>prepareFactChange({...args,sourceId:'test-source',source:{label:'test',url:'javascript:alert(1)',checked:today}}),
()=>prepareFactChange({...args,sourceId:'test-source',source:{label:'test',url:'https://user:password@example.test/',checked:today}}),
()=>prepareFactChange({...args,sourceId:'test-source',source:{label:'test',url:'https://example.test',checked:'2026-02-30'}}),
()=>prepareFactChange({...args,sourceId:'test-source',source:{label:'test',url:'https://example.test',checked:'2026-11-30'}}),
()=>buildFactPatch(base,[first,first],visits),
()=>buildFactPatch('main',[first],visits),
()=>buildFactPatch(base,[{...first,previous:null}],visits)
])assert.throws(reject);
console.log('Editor: profile fields, source validation, immutable old facts, conflict guards and patch shape checked.');
