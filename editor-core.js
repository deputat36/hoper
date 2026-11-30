import { fields, placeType } from './scripts/place-types.mjs';
import featureData from './data/place-features.js';

const own = (obj,key)=>Object.hasOwn(obj,key);
const same = (a,b)=>JSON.stringify(a)===JSON.stringify(b);
const keyOK = value=>typeof value==='string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const dateOK = value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value+'T00:00:00Z')) && new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const fail = message=>{throw Error(message)};
export function editableFields(place){
  const profile=placeType(place);
  return [...new Set([...profile.priorities,'format','location','contacts'])].map(key=>({key,label:fields[key]}));
}
export function factDependencies(id, field, features = featureData) {
  return Object.entries(features.records[id] ?? {})
    .filter(([, record]) => record.evidence.fact === field)
    .map(([key]) => features.definitions[key].label);
}
export function editorRows(catalog,visits){
  return catalog.places.map(place=>{
    const facts=visits.places[place.id]?.facts??{};
    const profile=placeType(place);
    const missing=profile.checks.filter(([key])=>!own(facts,key)).map(([key,question])=>({key,question}));
    return {place,profile:profile.label,factCount:Object.keys(facts).length,missing};
  });
}
export function sourceMetadata(source,today=new Date().toISOString().slice(0,10)){
  if(!source || Object.keys(source).sort().join(',')!=='checked,label,url' ||
    typeof source.label!=='string'||!source.label.trim()||source.label.length>300||
    typeof source.url!=='string'||source.url.length>3000||!dateOK(source.checked)||source.checked>today)
    fail('Укажите название, HTTPS-ссылку и фактическую дату проверки источника.');
  let url;try{url=new URL(source.url)}catch{fail('Некорректная ссылка источника.')}
  if(url.protocol!=='https:'||!url.hostname||url.username||url.password)fail('Допустима только HTTPS-ссылка без учётных данных.');
  return {label:source.label.trim(),url:source.url,checked:source.checked};
}
export function prepareFactChange({catalog,visits,id,field,text,sourceId,source,reviewed,today,features=featureData}){
  const place=catalog.places.find(p=>p.id===id);
  if(!place||!editableFields(place).some(f=>f.key===field))fail('Поле не соответствует типу места.');
  if(reviewed!==true)fail('Подтвердите проверку конкретного факта по источнику.');
  if(!keyOK(sourceId)||typeof text!=='string'||!text.trim()||text.length>4000)fail('Укажите текст факта и допустимый ID источника.');
  const known=own(visits.sources,sourceId)?visits.sources[sourceId]:null;
  const metadata=sourceMetadata(source??known,today);
  if(known&&!same(metadata,{label:known.label,url:known.url,checked:known.checked}))fail('ID источника уже занят другим значением. Создайте новый ID.');
  const previous=visits.places[id]?.facts?.[field]??null;
  const next={text:text.trim(),source:sourceId};
  // Do not drop structured phone links or change a fact supporting a feature implicitly.
  if(previous?.phone)next.phone={...previous.phone};
  if(same(previous,next))fail('Факт не изменился.');
  if(previous?.phone)fail('Факт со структурированным телефоном требует отдельной редакционной проверки.');
  const linked = factDependencies(id, field, features);
  if (linked.length)
    fail('Сначала обновите доказательства характеристик: ' + linked.join(', ') + '.');
  return {id,field,previous,next,source:metadata};
}
export function buildFactPatch(base,changes,visits){
  if(typeof base!=='string'||!/^[a-f0-9]{40}$/.test(base))fail('Нужен полный SHA текущего Git HEAD.');
  if(!changes.length)fail('Нет изменений для экспорта.');
  const updates=new Map(), sources={}, seen=new Set();
  for(const c of changes){
    const k=c.id+'/'+c.field;
    if(seen.has(k))fail('Повторное изменение '+k);
    seen.add(k);
    if(!same(visits.places[c.id]?.facts?.[c.field]??null,c.previous))fail('Исходный факт изменился: '+k);
    const sid=c.next.source;
    if(own(sources,sid)&&!same(sources[sid],c.source))fail('Противоречие источников '+sid);
    sources[sid]=c.source;
    if(!updates.has(c.id))updates.set(c.id,{id:c.id,facts:{},previous_facts:{}});
    const update=updates.get(c.id);update.facts[c.field]=c.next;
    if(c.previous!==null)update.previous_facts[c.field]=c.previous;
  }
  return {base,sources,create:[],update:[...updates.values()]};
}
