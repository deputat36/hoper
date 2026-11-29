import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {parseResearch,reviewResearch,compareResearchFact,researchTasks,matchResearchPlace} from '../research-import.js';
const visits=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const p=catalog.places.find(x=>x.id==='bsk-museum');
const original=JSON.stringify(visits);
const fixture={metadata:{package_id:'TEST-ONLY'},places:[
{entity_id:'tmp-museum',name:p.name,location:p.locality,source_ids:['S01','S02']},
{entity_id:'tmp-unknown',name:'Уникальный тестовый объект 92847',location:'Неизвестно'}
],facts:[
{entity_id:'tmp-museum',field:'exhibition',value:visits.places[p.id].facts.exhibition.text,source_ids:['S01'],verification_status:'verified',publication_allowed:true},
{entity_id:'tmp-museum',field:'hours',value:'Тестовая строка'},
{entity_id:'tmp-museum',field:'exhibition',value:'Другой тест'},
{entity_id:'tmp-settlement',field:'history',value:'test'}
],sources:[{source_id:'S01',url:'https://example.test'}],settlements:[{entity_id:'tmp-settlement'}]};
const model=reviewResearch(parseResearch(JSON.stringify(fixture)),catalog,visits);
assert.equal(model.rows[0].candidates[0].id,p.id);
assert.equal(model.rows[1].state,'new_candidate');
assert(model.rows[0].sourceRefs.some(x=>x.id==='S02'&&!x.found));
assert.equal(model.unmatchedFacts,1);
assert(model.retainedSections.includes('settlements'));
assert.equal(compareResearchFact(fixture.facts[0],p,visits).state,'same');
assert.equal(compareResearchFact(fixture.facts[2],p,visits).state,'different');
assert.equal(compareResearchFact(fixture.facts[3],p,visits).state,'mapping_required');
assert.equal(parseResearch('Report\n\x60\x60\x60json\n'+JSON.stringify(fixture)+'\n\x60\x60\x60').packageId,'TEST-ONLY');
assert.equal(JSON.stringify(visits),original);
assert.equal(researchTasks(catalog,visits).publication_allowed,false);
for(const input of ['bad','{}','[]',JSON.stringify({...fixture,places:[fixture.places[0],fixture.places[0]]}),JSON.stringify({...fixture,metadata:{}})])assert.throws(()=>parseResearch(input));
assert.throws(()=>reviewResearch(parseResearch(JSON.stringify({...fixture,sources:[fixture.sources[0],fixture.sources[0]]})),catalog,visits),/повторный ID источника/);
assert(!matchResearchPlace({name:'Земская «красная» школа (Макашевка)',location:'Макашевка'},catalog).some(p=>p.id==='makashevka-reconciliation-square'));
const homonyms={places:[{id:'a',name:'Музей Память',locality:'Калинино',area:'А'},{id:'b',name:'Музей Память',locality:'Калинино',area:'Б'}]};
assert.equal(matchResearchPlace({name:'Музей Память',location:'Калинино'},homonyms).length,2);
console.log('Research import: matching suggestions, source refs, conflicts, nonpublication and task export checked.');
