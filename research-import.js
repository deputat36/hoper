import {normalize} from './search.js';
import {editorRows,editableFields} from './editor-core.js';

const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=x=>typeof x==='string'?x.trim():'';
const tokens=x=>new Set(normalize(x).split(' ').filter(Boolean));
const locality=x=>normalize(x).replace(/^(село|поселок|деревня|город|с|п|д|г) /,'');
const ids=x=>Array.isArray(x)?x.filter(v=>typeof v==='string'):[];
const generic=new Set(['храм','церковь','музей','памятник','село','поселок','школа','могила','братская','имени']);
function overlap(a,b,location){
  const excluded=new Set([...generic,...tokens(location)]);
  const A=tokens(a),B=tokens(b);let n=0;
  for(const x of A)if(B.has(x)&&!excluded.has(x))n++;
  return n/Math.max(1,new Set([...A,...B].filter(x=>!excluded.has(x))).size);
}
export function matchResearchPlace(record,catalog){
  const name=str(record.name), location=str(record.locality)||str(record.location), area=str(record.area)||str(record.admin);
  const explicit=str(record.site_id)||str(record.catalog_id);
  const candidates=[];
  for(const p of catalog.places){
    const sameLocality=!!location&&locality(location)===locality(p.locality);
    const sameArea=!!area&&normalize(area)===normalize(p.area);
    const nameExact=!!name&&[p.name,...(p.aliases??[])].some(n=>normalize(n)===normalize(name));
    const score=Math.max(...[p.name,...(p.aliases??[])].map(n=>overlap(name,n,location)));
    const idMatch=explicit===p.id;
    if(idMatch||nameExact||sameLocality&&score>=.25)
      candidates.push({id:p.id,name:p.name,locality:p.locality,area:p.area,score:idMatch?100:nameExact?(sameLocality?90:60):Math.round(score*40)+(sameArea?10:0),reason:idMatch?'Указан ID — проверить идентичность':nameExact?'Совпадение названия':'Похожие слова в том же населённом пункте'});
  }
  candidates.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  return candidates.slice(0,8);
}
export function parseResearch(text){
  if(typeof text!=='string'||text.length>8000000)throw Error('Пакет превышает допустимый размер 8 млн символов.');
  let raw;
  try{raw=JSON.parse(text)}catch{
    const blocks=[...text.matchAll(/\x60\x60\x60json\s*([\s\S]*?)\x60\x60\x60/gi)];
    if(blocks.length!==1)throw Error('Нужен один JSON-объект или один JSON-блок из отчёта.');
    try{raw=JSON.parse(blocks[0][1])}catch{throw Error('JSON-блок не удалось разобрать.')}
  }
  if(!object(raw)||!Array.isArray(raw.places)||raw.places.length>2000||
     (raw.facts!==undefined&&(!Array.isArray(raw.facts)||raw.facts.length>20000))||
     (raw.sources!==undefined&&!Array.isArray(raw.sources)&&!object(raw.sources)))throw Error('Формат не поддержан: ожидаются places, необязательные facts и sources.');
  const packageId=str(raw.metadata?.package_id)||str(raw.package_id);
  if(!packageId||packageId.length>200)throw Error('Укажите metadata.package_id.');
  const seen=new Set();
  for(const p of raw.places){
    const id=str(p?.entity_id)||str(p?.id);
    if(!object(p)||!id||id.length>200||seen.has(id)||!str(p.name))throw Error('Некорректный или повторный ID места: '+id);
    seen.add(id);
  }
  return {packageId,raw};
}
export function reviewResearch(parsed,catalog,visits){
  const {raw,packageId}=parsed;
  const sources=raw.sources??[];
  const sourceMap=new Map();
  for(const [id,source] of (Array.isArray(sources)?sources.filter(object).map(s=>[str(s.source_id)||str(s.id),s]):Object.entries(sources))){
    if(!id||!object(source)||sourceMap.has(id))throw Error('Некорректный или повторный ID источника: '+id);
    sourceMap.set(id,source);
  }
  const factsById=new Map();
  for(const f of raw.facts??[]){
    if(!object(f)||!str(f.entity_id))continue;
    if(!factsById.has(f.entity_id))factsById.set(f.entity_id,[]);
    factsById.get(f.entity_id).push(f);
  }
  const rows=raw.places.map(p=>{
    const id=str(p.entity_id)||str(p.id);
    const facts=factsById.get(id)??[];
    const candidates=matchResearchPlace(p,catalog);
    const refs=[...new Set([...ids(p.source_ids),...facts.flatMap(f=>ids(f.source_ids))])];
    return {id,name:p.name,location:str(p.locality)||str(p.location),description:str(p.description),candidates,
      state:candidates.length?'match_review':'new_candidate',facts,sourceRefs:refs.map(id=>({id,found:sourceMap.has(id),source:sourceMap.get(id)??null}))};
  });
  const rowIds=new Set(rows.map(r=>r.id));
  return {packageId,rows,unmatchedFacts:(raw.facts??[]).filter(f=>!rowIds.has(f?.entity_id)).length,
    retainedSections:Object.keys(raw).filter(k=>!['places','facts','sources'].includes(k))};
}
export function compareResearchFact(f,place,visits){
  if(!place||!editableFields(place).some(x=>x.key===f.field)||typeof f.value!=='string')return {state:'mapping_required'};
  const old=visits.places[place.id]?.facts?.[f.field]??null;
  return {state:!old?'missing':normalize(old.text)===normalize(f.value)?'same':'different',old};
}
export function researchTasks(catalog,visits){
  return {schemaVersion:1,kind:'research_tasks',publication_allowed:false,items:editorRows(catalog,visits).flatMap(r=>r.missing.map(m=>({place_id:r.place.id,name:r.place.name,region:r.place.region,area:r.place.area,locality:r.place.locality,field:m.key,question:m.question,source_required:true})))};
}
