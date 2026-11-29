import {prepareFactChange} from './editor-core.js';
import {parseResearch,reviewResearch,matchResearchPlace} from './research-import.js';
import {recordedFeatures} from './features.js';
import {fields} from './scripts/place-types.mjs';
import registry from './data/entity-registry.js';

const own=(o,k)=>Object.hasOwn(o,k);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=m=>{throw Error(m)};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const day=86400000;
const dateMs=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x?Date.parse(x+'T00:00:00Z'):NaN;
export function restoreFactDraft(report,catalog,visits,options={}){
  if(report?.kind!=='internal_fact_draft'||report.schemaVersion!==1||report.publication_allowed!==false||!Array.isArray(report.changes)||report.changes.length>5000)fail('Неподдерживаемый черновик фактов.');
  const changes=[],blocked=[],seen=new Set();
  for(const entry of report.changes){
    try{
      if(!object(entry)||!object(entry.next))fail('Некорректная запись.');
      const k=entry.id+'/'+entry.field;
      if(seen.has(k))fail('Повторное поле.');
      seen.add(k);
      if(!same(visits.places[entry.id]?.facts?.[entry.field]??null,entry.previous))fail('Исходный факт изменился. Сравните его заново.');
      // Restored data are never automatically approved for export.
      const change=prepareFactChange({catalog,visits,id:entry.id,field:entry.field,text:entry.next.text,sourceId:entry.next.source,source:entry.source,reviewed:true,today:options.today});
      changes.push(change);
    }catch(e){blocked.push({entry,reason:e.message});}
  }
  return {changes,blocked};
}
export function restoreResearchReview(report,catalog,visits){
  if(report?.kind!=='internal_research_review'||report.publication_allowed!==false||typeof report.original_text!=='string'||!Array.isArray(report.decisions)||report.decisions.length>2000)fail('Неподдерживаемый внутренний отчёт.');
  const parsed=parseResearch(report.original_text);
  if(parsed.packageId!==report.package_id)fail('ID пакета не совпадает.');
  const model=reviewResearch(parsed,catalog,visits), valid=new Set(model.rows.map(r=>r.id)), targets=new Set(catalog.places.map(p=>p.id));
  const decisions=new Map(),blocked=[],seen=new Set();
  for(const d of report.decisions){
    if(!object(d)||!valid.has(d.id)||seen.has(d.id)||!(d.target==='__new__'||targets.has(d.target))){blocked.push(d);continue;}
    seen.add(d.id);decisions.set(d.id,d.target);
  }
  return {parsed,model,decisions,blocked,originalText:report.original_text};
}
export const refreshPeriods={hours:60,tickets:60,price:60,booking:90,contacts:180,checkin:90,rooms:90,facilities:90,pets:90,food:90,parking:180,accessibility:180,permit:30,restrictions:30,swimming:30,season:90,services:60,program:60,equipment:90,arrival:180,terrain:90,interior:90};
export function refreshTasks(catalog,visits,{asOf=new Date().toISOString().slice(0,10)}={}){
  const now=dateMs(asOf);if(!Number.isFinite(now))fail('Некорректная дата очереди.');
  const items=[];
  for(const p of catalog.places){
    for(const [field,f] of Object.entries(visits.places[p.id]?.facts??{})){
      if(!own(refreshPeriods,field))continue;
      const source=visits.sources[f.source], checked=source?.checked??null, age=(now-dateMs(checked))/day, period=refreshPeriods[field];
      const state=!Number.isFinite(age)||age<0?'unknown_date':age>period?'overdue':'scheduled';
      items.push({kind:'fact',place_id:p.id,name:p.name,locality:p.locality,field,label:fields[field]??field,text:f.text,source_id:f.source,checked,period,state,due:state==='unknown_date'?null:new Date(dateMs(checked)+(period+1)*day).toISOString().slice(0,10),priority:['permit','restrictions','swimming','arrival','interior'].includes(field)?'safety':'normal'});
    }
    for(const f of recordedFeatures(p,{asOf})){
      if(f.state==='reported')continue;
      items.push({kind:'feature',place_id:p.id,name:p.name,locality:p.locality,field:f.key,label:f.label,text:f.evidence.text,source_id:f.evidence.source,checked:f.evidence.checked,state:f.state,priority:['permit_required','fishing_allowed'].includes(f.key)?'safety':'normal'});
    }
  }
  const rank=x=>x.state==='scheduled'?3:x.priority==='safety'?0:x.state==='historical'?2:1;
  items.sort((a,b)=>rank(a)-rank(b)||(a.due??'').localeCompare(b.due??'')||a.place_id.localeCompare(b.place_id));
  return {kind:'internal_refresh_tasks',schemaVersion:1,publication_allowed:false,asOf,items};
}
export function newPlaceDraft(input,catalog){
  if(!object(input))fail('Некорректный черновик.');
  const id=String(input.id??'').trim(),name=String(input.name??'').trim();
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)||id.length>100||!name||name.length>250)fail('Укажите название и постоянный ID латиницей.');
  if(catalog.places.some(p=>p.id===id))fail('Такой ID уже есть в каталоге.');
  const locality=registry.localities.find(l=>l.id===input.localityId);
  const area=registry.areas.find(a=>a.id===locality?.areaId),region=registry.regions.find(r=>r.id===area?.regionId);
  if(!region)fail('Выберите территориальное обозначение из реестра.');
  if(!['nature','museums','history','culture','leisure','stay'].includes(input.category))fail('Выберите категорию.');
  const place={id,name,category:input.category,region:region.name,area:area.name,locality:locality.name,address:String(input.address??'').trim(),intro:String(input.intro??'').trim(),see:String(input.see??'').trim(),visit:String(input.visit??'').trim(),access:'verify'};
  const sourceUrl=String(input.sourceUrl??'').trim();
  if(sourceUrl){let url;try{url=new URL(sourceUrl)}catch{fail('Некорректная ссылка источника.')}if(url.protocol!=='https:'||!url.hostname||url.username||url.password||sourceUrl.length>3000)fail('Источник должен быть HTTPS-ссылкой без учётных данных.');}
  const warnings=[];
  for(const k of ['intro','see','visit'])if(!place[k])warnings.push('Не заполнено: '+k);
  if(!sourceUrl)warnings.push('Не указан источник.');
  warnings.push('Проверить существование, географию, тип карточки, посещение и источники.');
  return {kind:'internal_place_draft',schemaVersion:1,publication_allowed:false,place,localityId:locality.id,sourceUrl,notes:String(input.notes??'').slice(0,10000),candidates:matchResearchPlace(place,catalog),warnings,precision:'unknown',nav:false};
}
