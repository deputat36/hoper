// Explicit local-only transfer. Never read or write unrelated browser storage keys.
import {stopKey,roundTripKey,bookmarkKey} from './trip.js';
import {libraryKey,tripModeKey,libraryLimit,createTripLibrary} from './trip-library.js';
import {timeKey} from './trip-time.js';
import {dayPlanKey,clockMinutes,validDayDate} from './trip-days.js';
import {expenseKey,expenseCategories} from './trip-expenses.js';
import {tripEventKey,validateEventSelection} from './trip-events.js';
export const transferKeys=Object.freeze([bookmarkKey,stopKey,roundTripKey,timeKey,dayPlanKey,tripModeKey,expenseKey,tripEventKey,libraryKey]);
export const MAX_BACKUP=4*1024*1024;
const snapshotKeys=transferKeys.slice(1,-1);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const require=(ok,msg='Некорректный формат резервной копии.')=>{if(!ok)throw Error(msg);};
const id=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,119}$/.test(v);
const ids=v=>Array.isArray(v)&&v.length<=10000&&v.every(id)&&new Set(v).size===v.length;
const minutes=v=>Number.isInteger(v)&&v>=0&&v<=10080;
const amount=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
const clock=v=>v===''||clockMinutes(v)!==null;
const map=(v,k,f)=>record(v)&&Object.keys(v).length<=10000&&Object.entries(v).every(([key,value])=>k(key)&&f(value));
const only=(v,keys)=>record(v)&&Object.keys(v).every(k=>keys.includes(k));
function validateRaw(key,raw){
 if(raw===null)return;
 require(typeof raw==='string'&&raw.length<=MAX_BACKUP);
 if(key===roundTripKey){require(['0','1'].includes(raw));return;}
 if(key===tripModeKey){require(['auto','pd'].includes(raw));return;}
 const v=JSON.parse(raw);
 if(key===bookmarkKey||key===stopKey){require(ids(v));return;}
 if(key===timeKey){
  require(only(v,['visits','breaks','road','roadSignature'])&&map(v.visits,id,n=>n===null||minutes(n))&&minutes(v.breaks)&&(v.road===null||minutes(v.road))&&typeof v.roadSignature==='string');return;
 }
 if(key===expenseKey){require(only(v,['visits','extras'])&&map(v.visits,id,n=>n===null||amount(n))&&map(v.extras,k=>Object.hasOwn(expenseCategories,k),amount));return;}
 if(key===dayPlanKey){
  require(only(v,['boundaries','settings'])&&ids(v.boundaries)&&map(v.settings,id,d=>only(d,['date','arrivals','start','end','breaks','road','signature'])&&(d.date===''||validDayDate(d.date))&&map(d.arrivals,id,clock)&&clock(d.start)&&clock(d.end)&&minutes(d.breaks)&&(d.road===null||minutes(d.road))&&typeof d.signature==='string'));return;
 }
 if(key===tripEventKey){validateEventSelection(v);return;}
 if(key===libraryKey){
  require(only(v,['version','next','trips'])&&v.version===1&&Number.isSafeInteger(v.next)&&v.next>0&&Array.isArray(v.trips)&&v.trips.length<=libraryLimit);
  const seen=new Set();
  for(const t of v.trips){
   require(only(t,['id','name','snapshot'])&&typeof t.id==='string'&&/^t[1-9]\d*$/.test(t.id)&&Number(t.id.slice(1))<v.next&&!seen.has(t.id)&&typeof t.name==='string'&&t.name.trim()&&t.name.length<=100&&Array.isArray(t.snapshot)&&[5,6,7].includes(t.snapshot.length));
   seen.add(t.id);t.snapshot.forEach((value,i)=>validateRaw(snapshotKeys[i],value));
  }
  // Also use the application's existing library validator.
  require(createTripLibrary(()=>({getItem:k=>k===libraryKey?raw:null})).list().ok);
  return;
 }
 throw Error('Неизвестный тип данных.');
}
function verify(data){
 require(only(data,['schema','created','values'])&&data.schema==='prikhoperye-travel-backup-v1'&&typeof data.created==='string'&&Number.isFinite(Date.parse(data.created))&&record(data.values)&&Object.keys(data.values).length===transferKeys.length&&transferKeys.every(k=>Object.hasOwn(data.values,k)));
 for(const k of transferKeys)validateRaw(k,data.values[k]);
 return data;
}
export function capture(storage){
 return verify({schema:'prikhoperye-travel-backup-v1',created:new Date().toISOString(),values:Object.fromEntries(transferKeys.map(k=>[k,storage.getItem(k)]))});
}
export function parseBackup(text){
 require(typeof text==='string'&&new TextEncoder().encode(text).length<=MAX_BACKUP,'Файл превышает 4 МиБ.');
 return verify(JSON.parse(text));
}
export function serializeBackup(storage){
 const raw=JSON.stringify(capture(storage),null,2);require(new TextEncoder().encode(raw).length<=MAX_BACKUP,'Копия слишком большая.');return raw;
}
const lib=v=>JSON.parse(v??'{"version":1,"next":1,"trips":[]}');
const snap=v=>snapshotKeys.map(k=>v[k]);
const emptySnap=s=>s.every((v,i)=>v===null||(i===0&&v==='[]')||(i===1&&v==='0')||(i===4&&v==='auto'));
const normalizedSnap=s=>snapshotKeys.map((k,i)=>i===0?JSON.parse(s[i]??'[]'):i===1?(s[i]==='1'?'1':'0'):i===4?(s[i]==='pd'?'pd':'auto'):s[i]===null||s[i]===undefined?null:JSON.parse(s[i]));
const sameSnap=(a,b)=>JSON.stringify(normalizedSnap(a))===JSON.stringify(normalizedSnap(b));
export function previewTransfer(storage,incoming){
 const source=verify(incoming).values,prior=capture(storage).values,next={...prior};
 const favorites=[...new Set([...JSON.parse(prior[bookmarkKey]??'[]'),...JSON.parse(source[bookmarkKey]??'[]')])];
 next[bookmarkKey]=JSON.stringify(favorites);
 const current=lib(prior[libraryKey]),original=current.trips.length;
 function append(name,snapshot){
  if(current.trips.some(t=>t.name===name&&sameSnap(t.snapshot,snapshot)))return;
  require(current.trips.length<libraryLimit,'В библиотеке недостаточно места (до 40 путешествий). Ничего не изменено.');
  require(Number.isSafeInteger(current.next+1),'Счётчик путешествий переполнен.');
  current.trips.push({id:'t'+current.next++,name,snapshot:[...snapshot]});
 }
 for(const t of lib(source[libraryKey]).trips)append(t.name,t.snapshot);
 let draft='unchanged';
 if(!emptySnap(snap(source))){
  if(emptySnap(snap(prior))){snapshotKeys.forEach(k=>next[k]=source[k]);draft='restored';}
  else if(!sameSnap(snap(prior),snap(source))){
   if(!current.trips.some(t=>sameSnap(t.snapshot,snap(source))))append('Перенесённый черновик',snap(source));
   draft='saved-copy';
  }
 }
 next[libraryKey]=JSON.stringify(current);
 const result=verify({schema:'prikhoperye-travel-backup-v1',created:incoming.created,values:next});
 return {prior,next:result.values,favorites:favorites.length,added:current.trips.length-original,draft};
}
export function applyTransfer(storage,preview){
 require(transferKeys.every(k=>storage.getItem(k)===preview.prior[k]),'Данные изменились после предпросмотра. Повторите проверку.');
 verify({schema:'prikhoperye-travel-backup-v1',created:new Date().toISOString(),values:preview.next});
 const write=(k,v)=>v===null?storage.removeItem(k):storage.setItem(k,v);
 const changed=[];
 try{
  for(const k of transferKeys)if(preview.next[k]!==preview.prior[k]){write(k,preview.next[k]);changed.push(k);}
 }catch{
  let rollback=true;
  for(const k of changed.reverse())try{write(k,preview.prior[k]);}catch{rollback=false;}
  throw Error(rollback?'Не удалось сохранить копию. Прежние данные восстановлены.':'Не удалось полностью восстановить прежние данные. Используйте скачанную резервную копию.');
 }
}
