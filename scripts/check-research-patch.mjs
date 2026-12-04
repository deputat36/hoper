// Read-only gate for publication patches accepted by apply-release.py.
// node scripts/check-research-patch.mjs docs/release-XYZ-places.json
// No argument: run regression fixtures (existing CI check-*.mjs loop).
// A pass is NOT publication approval: inspect warnings, then run apply-release.py.
import assert from 'node:assert/strict';
import { isDeepStrictEqual as equal } from 'node:util';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import catalog from '../data/catalog.js';
import { validateRelations } from '../relation-core.js';
import { fields, placeType } from './place-types.mjs';

const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.trim().length > 0;
const idOk = v => typeof v === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);
const norm = v => String(v ?? '').toLocaleLowerCase('ru').replace(/ё/g,'е')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const locality = v => norm(v).replace(/^(?:село|с|деревня|д|город|г|поселок|пос|пгт|п|хутор|х)\s+/u,'');
const area = v => norm(v).replace(/\s+(?:муниципальный округ|муниципальный район|городской округ|район)$/u,'');
const addr = v => norm(v).replace(/(?:^|\s)(?:ул|улица)(?=\s)/gu,' ').replace(/(?:^|\s)(?:дом|д)\s+(?=\d)/gu,' ').replace(/\s+/g,' ').trim();
const scope = p => [norm(p.region),area(p.area),locality(p.locality)].join('|');
const aliases = p => Array.isArray(p.aliases) ? p.aliases.filter(text).map(norm) : [];
const urlKey = v => {try { const u=new URL(v); if(u.protocol!=='https:'||u.username||u.password)return null;
  u.hash='';return u.href; } catch{return null;}};
const validDate = v => typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const keysOk=(o,required,allowed=required)=>obj(o)&&required.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>allowed.includes(k));
const cardFields=['id','name','category','region','area','locality','address','intro','see','visit','access'];
const optional=['official','lodgingType','aliases','intents'];
const categories=['museums','culture','history','leisure','nature','stay'];
const regions=['Воронежская область','Тамбовская область','Саратовская область','Волгоградская область'];
const access=['outdoor','schedule','booking','restricted','verify'];

export function preflight(patch, existing, editorial) {
  const errors=[], warnings=[], used=new Set();
  const fail=(code,id,detail)=>errors.push({code,id,detail});
  const warn=(code,id,detail)=>warnings.push({code,id,detail});
  const result=()=>({ok:errors.length===0,errors,warnings,counts:{create:patch?.create?.length??0,update:patch?.update?.length??0,relations:patch?.relations?.length??0}});
  if(!keysOk(patch,['base','sources','create','update'],['base','sources','create','update','relations']) ||
    !obj(patch.sources)||!Array.isArray(patch.create)||!Array.isArray(patch.update)||
    (patch.relations!==undefined&&!Array.isArray(patch.relations))){
    fail('patch_shape',null,'Expected publication-only patch; research candidates stay outside it'); return result();
  }
  if(typeof patch.base!=='string'||! /^[a-f0-9]{40}$/.test(patch.base))fail('base',null,'Full Git SHA required');
  const sourceIndex={...editorial.sources,...patch.sources};
  const known=new Map(existing.places.map(p=>[p.id,p]));
  const seen=new Set(),pending=[];
  const attach=(id,sid)=>{
    if(!idOk(sid)||!Object.hasOwn(patch.sources,sid))fail('missing_patch_source',id,String(sid));
    else used.add(sid);
  };
  for(const [sid,s] of Object.entries(patch.sources)){
    if(!idOk(sid)||!keysOk(s,['url','label','checked'])||!text(s.label)||!urlKey(s.url)||!validDate(s.checked)){
      fail('source_shape',sid,'HTTPS source, label and valid calendar date required');continue;
    }
    if(Object.hasOwn(editorial.sources,sid)&&!equal(editorial.sources[sid],s))fail('source_conflict',sid,'Existing source metadata differs');
    const matches=Object.entries(sourceIndex).filter(([k,v])=>k!==sid&&urlKey(v?.url)===urlKey(s.url)).map(([k])=>k);
    if(matches.length)warn('source_url_reuse',sid,matches);
  }
  for(const entry of patch.create){
    if(!keysOk(entry,['id','place','facts'],['id','place','facts','related'])||!idOk(entry.id)||
      !keysOk(entry.place,cardFields,[...cardFields,...optional])){
      fail('create_shape',entry?.id??null,'Unsupported or missing create fields');continue;
    }
    const p=entry.place,id=entry.id;
    if(p.id!==id||!cardFields.filter(k=>k!=='address').every(k=>text(p[k]))||typeof p.address!=='string'||
      !categories.includes(p.category)||!regions.includes(p.region)||!access.includes(p.access)||
      optional.filter(k=>k==='official'||k==='lodgingType').some(k=>Object.hasOwn(p,k)&&typeof p[k]!=='string')||
      ['aliases','intents'].some(k=>Object.hasOwn(p,k)&&(!Array.isArray(p[k])||!p[k].every(text)))||
      (p.official&&!urlKey(p.official))||
      (p.category==='stay'?!['hotel','guesthouse','base'].includes(p.lodgingType):Object.hasOwn(p,'lodgingType'))){
      fail('create_fields',id,'Invalid place, access, official URL or lodging type');continue;
    }
    if(known.has(id)){
      const old=known.get(id);
      if(Object.entries(p).some(([k,v])=>!equal(old[k],v)))fail('existing_id',id,'CREATE would conflict with current place; consider UPDATE');
      else warn('existing_create',id,'Already present; verify idempotence in importer');
    }
    for(const old of known.values()){
      if(old.id===id||scope(old)!==scope(p))continue;
      if(norm(p.name)===norm(old.name)||aliases(old).includes(norm(p.name))||aliases(p).includes(norm(old.name)))
        warn('name_or_alias_candidate',id,old.id);
      if(addr(p.address)&&addr(p.address)===addr(old.address))warn('shared_address_candidate',id,old.id);
    }
    known.set(id,p);pending.push(entry);
  }
  for(const entry of patch.update){
    if(!keysOk(entry,['id','facts'],['id','facts','action','previous_facts','search_terms','address'])||!idOk(entry.id)){
      fail('update_shape',entry?.id??null,'Unsupported update fields');continue;
    }
    if(!existing.places.some(p=>p.id===entry.id))fail('unknown_update',entry.id,'UPDATE target must already exist');
    if(Object.hasOwn(entry,'address')){
      const edit=entry.address,p=known.get(entry.id);
      if(!keysOk(edit,['previous','value','source','reviewed_pages'])||
         ![edit.previous,edit.value].every(v=>text(v)&&v===v.trim()&&!/[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/.test(v))||
         edit.previous===edit.value){
        fail('address_shape',entry.id,'Expected distinct nonempty single-line previous and new addresses');
      }else{
        if(!idOk(edit.source)||entry.facts?.location?.source!==edit.source)fail('address_source',entry.id,'Supply a location fact with the same source');
        const alreadyApplied=p?.address===edit.value&&equal(editorial.places[entry.id]?.facts?.location,entry.facts?.location);
        if(p&&p.address!==edit.previous&&!alreadyApplied)fail('address_conflict',entry.id,'Current address or source fact differs');
        const pages=[...new Set([p?.path,...(existing.routes??[]).filter(r=>r.stops.includes(entry.id)).map(r=>r.path)])].filter(Boolean).sort();
        if(!Array.isArray(edit.reviewed_pages)||!equal([...edit.reviewed_pages].sort(),pages))
          fail('address_review',entry.id,'Review card metadata and route stop labels: '+pages.join(', '));
      }
    }
    pending.push(entry);
  }
  for(const e of pending){
    const id=e.id,p=known.get(id);
    if(seen.has(id))fail('duplicate_entry',id,'One create/update operation per ID');
    seen.add(id);
    if(!obj(e.facts)||!Object.keys(e.facts).length){fail('empty_facts',id,'No publication facts');continue;}
    let profile;
    if(p)try{profile=placeType(p);}catch(err){fail('profile',id,err.message);}
    const previous=e.previous_facts??{};
    if(!obj(previous)||Object.keys(previous).some(k=>!Object.hasOwn(e.facts,k)||!obj(previous[k])))fail('previous_facts',id,'Each previous fact must correspond to a replacement');
    for(const [field,f] of Object.entries(e.facts)){
      if(!keysOk(f,['text','source'],['text','source','phone'])||!text(f.text)||!idOk(f.source)){
        fail('fact_shape',id,field);continue;
      }
      if(!Object.hasOwn(fields,field)||(profile&&!profile.priorities.includes(field)&&!['location','format','contacts'].includes(field)))
        warn('profile_review',id,field+' — verify explicit profile integration before build');
      if(f.phone!==undefined&&(!keysOk(f.phone,['number','label'])||typeof f.phone.number!=='string'||!/^\+[1-9]\d{7,14}$/.test(f.phone.number)||!text(f.phone.label)))fail('phone',id,field);
      const old=editorial.places[id]?.facts?.[field];
      if(!equal(old,f)&&!equal(old,previous?.[field]))fail('fact_conflict',id,field+' — provide current previous_facts, or reconcile manually');
      attach(id,f.source);
    }
    if(e.action!==undefined){
      if(!keysOk(e.action,['label','source'],['label','source','kind'])||!text(e.action.label)||(e.action.kind!==undefined&&e.action.kind!=='map'))fail('action',id,'Invalid visit action');
      else{attach(id,e.action.source);const old=editorial.places[id]?.action;if(old&&!equal(old,e.action))fail('action_conflict',id,'Existing action differs');}
    }
    if(e.search_terms!==undefined&&(!Array.isArray(e.search_terms)||!e.search_terms.every(text)))fail('search_terms',id,'Expected nonempty strings');
    if(e.related!==undefined&&(!Array.isArray(e.related)||new Set(e.related).size!==e.related.length||e.related.some(k=>k===id||!known.has(k))))fail('related',id,'Unknown, repeated or self-referencing related place');
  }
  const relations=[...(editorial.relations??[])];
  for(const edge of patch.relations??[]){
    if(!keysOk(edge,['from','to','type','source'])){fail('relation_shape',null,'Invalid relation');continue;}
    attach(edge.from,edge.source);
    if(!relations.some(old=>equal(old,edge)))relations.push(edge);
  }
  try{validateRelations({places:[...known.values()]},{sources:sourceIndex,relations});}catch(err){fail('relations',null,err.message);}
  for(const sid of Object.keys(patch.sources))if(!used.has(sid))fail('unused_source',sid,'Source has no publication fact, action or relation');
  return result();
}

const base='a'.repeat(40),p={id:'a',name:'Ёлка',region:regions[0],area:'Районский район',locality:'село Тест',category:'history',address:'ул. Лесная, д. 1',intro:'Описание',see:'Осмотр',visit:'Уточнить',access:'verify'};
const s={url:'https://example.org/',label:'Источник',checked:'2026-01-01'};
const f={text:'Сведения',source:'s'};
const existing={places:[p]},ed={sources:{},places:{},relations:[]};
const fresh={base,sources:{s},create:[{id:'b',place:{...p,id:'b',name:'Елка',locality:'с. Тест',address:'Лесная улица, 1'},facts:{location:f}}],update:[]};
let report=preflight(fresh,existing,ed);
assert.equal(report.ok,true);assert.ok(report.warnings.some(w=>w.code==='name_or_alias_candidate'));
assert.ok(report.warnings.some(w=>w.code==='shared_address_candidate'));
assert.equal(preflight({...fresh,sources:{s:{...s,checked:'2026-02-30'}}},existing,ed).ok,false);
assert.equal(preflight({...fresh,create:[{...fresh.create[0],place:{...fresh.create[0].place,lat:1}}]},existing,ed).ok,false);
assert.equal(preflight({base,sources:{s},create:[],update:[{id:'missing',facts:{location:f}}]},existing,ed).ok,false);
const prior={...ed,places:{a:{facts:{location:{text:'Старое',source:'old'}}}}};
const update={base,sources:{s},create:[],update:[{id:'a',facts:{location:f}}]};
assert.equal(preflight(update,existing,prior).ok,false);
assert.equal(preflight({...update,update:[{...update.update[0],previous_facts:prior.places.a.facts}]},existing,prior).ok,true);
assert.equal(preflight({...fresh,relations:[{from:'a',to:'b',type:'contains',source:'s'},{from:'b',to:'a',type:'contains',source:'s'}]},existing,ed).ok,false);
if(process.argv[2]){
  const patch=JSON.parse(await readFile(process.argv[2],'utf8'));
  const editorial=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
  const review=preflight(patch,catalog,editorial);
  const head=execFileSync('git',['rev-parse','HEAD'],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'}).trim();
  if(patch.base!==head)review.warnings.push({code:'base_review',id:null,detail:'Patch base differs from HEAD; reconcile before applying',head});
  console.log(JSON.stringify(review,null,2));
  if(!review.ok)process.exitCode=1;
}else console.log('Research patch preflight fixtures: OK');
