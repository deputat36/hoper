import {stopKey,roundTripKey} from './trip.js?v=storage-status-1';
import {timeKey} from './trip-time.js?v=module-unify-1';
import {dayPlanKey} from './trip-days.js?v=2';
import {expenseKey} from './trip-expenses.js?v=module-unify-1';
import {tripEventKey,validateEventSelection} from './trip-events.js?v=session-status-1';

export const libraryKey='prikhoperye100.trip.library.v1';
export const tripModeKey='prikhoperye100.trip.mode.v1';
export const libraryLimit=40;
const keys=[stopKey,roundTripKey,timeKey,dayPlanKey,tripModeKey,expenseKey,tripEventKey];
const empty=['[]','0',null,null,'auto',null,null];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const cleanName=value=>typeof value==='string'?value.trim().slice(0,100):'';
const validSnapshot=value=>Array.isArray(value)&&([5,6,keys.length].includes(value.length))&&value.every(v=>v===null||typeof v==='string');

function normalize(raw){
  if(!validSnapshot(raw))throw Error('invalid snapshot');
  raw=[...raw];while(raw.length<keys.length)raw.push(null);
  const stops=JSON.parse(raw[0]??'[]');
  if(!Array.isArray(stops)||stops.some(id=>typeof id!=='string'))throw Error('invalid stops');
  for(const field of [2,3,5]){
    if(raw[field]===null)continue;
    const parsed=JSON.parse(raw[field]);
    if(!parsed||Array.isArray(parsed)||typeof parsed!=='object')throw Error('invalid settings');
  }
  if(raw[6]!==null)validateEventSelection(JSON.parse(raw[6]));
  return [JSON.stringify(stops),raw[1]==='1'?'1':'0',raw[2],raw[3],raw[4]==='pd'?'pd':'auto',raw[5],raw[6]];
}
export function createTripLibrary(getStorage){
  function read(){
    const raw=getStorage().getItem(libraryKey);
    if(raw===null)return {version:1,next:1,trips:[]};
    const data=JSON.parse(raw);
    if(data?.version!==1||!Number.isSafeInteger(data.next)||data.next<1||!Array.isArray(data.trips)||data.trips.length>libraryLimit)throw Error('invalid library');
    const seen=new Set();
    for(const entry of data.trips){
      if(!entry||!/^t[1-9]\d*$/.test(entry.id)||seen.has(entry.id)||!cleanName(entry.name)||!validSnapshot(entry.snapshot)||Number(entry.id.slice(1))>=data.next)throw Error('invalid entry');
      normalize(entry.snapshot);seen.add(entry.id);
    }
    return data;
  }
  function capture(){return normalize(keys.map(key=>getStorage().getItem(key)));}
  function commit(data){getStorage().setItem(libraryKey,JSON.stringify(data));}
  function add(data,name,snapshot){
    if(data.trips.length>=libraryLimit)return null;
    const entry={id:'t'+data.next++,name:cleanName(name),snapshot:[...snapshot]};
    data.trips.push(entry);return entry;
  }
  function apply(snapshot){
    const storage=getStorage(),previous=keys.map(key=>storage.getItem(key));
    const set=(key,value)=>value===null?storage.removeItem(key):storage.setItem(key,value);
    try{keys.forEach((key,i)=>set(key,snapshot[i]));}
    catch(error){
      // A saved backup was committed before this operation. Roll back the draft.
      for(let i=0;i<keys.length;i++)try{set(keys[i],previous[i]);}catch{}
      throw error;
    }
  }
  function open(id){
    try{
      const data=read(),current=capture();
      const entry=id===null?null:data.trips.find(t=>t.id===id);
      if(id!==null&&!entry)return {ok:false,issue:'missing'};
      const target=entry?normalize(entry.snapshot):empty;
      if(same(current,target))return {ok:true,backup:false};
      let backup=false;
      if(!same(current,empty)&&!data.trips.some(t=>same(normalize(t.snapshot),current))){
        const saved=add(data,'Автосохранённый черновик',current);
        if(!saved)return {ok:false,issue:'full'};
        // Never overwrite the working draft until its backup is durable.
        commit(data);backup=true;
      }
      apply(target);return {ok:true,backup};
    }catch{return {ok:false,issue:'storage'};}
  }
  return {
    list(){
      try{return {ok:true,trips:read().trips.map(t=>({id:t.id,name:t.name,count:JSON.parse(t.snapshot[0]??'[]').length,mode:t.snapshot[4],round:t.snapshot[1]==='1',events:Object.keys(JSON.parse(normalize(t.snapshot)[6]??'{}')).length}))};}
      catch{return {ok:false,trips:[],issue:'storage'};}
    },
    save(name){
      name=cleanName(name);if(!name)return {ok:false,issue:'name'};
      try{const data=read(),entry=add(data,name,capture());if(!entry)return {ok:false,issue:'full'};commit(data);return {ok:true,id:entry.id};}
      catch{return {ok:false,issue:'storage'};}
    },
    open,
    rename(id,name){
      name=cleanName(name);if(!name)return {ok:false,issue:'name'};
      try{const data=read(),entry=data.trips.find(t=>t.id===id);if(!entry)return {ok:false,issue:'missing'};entry.name=name;commit(data);return {ok:true};}
      catch{return {ok:false,issue:'storage'};}
    },
    remove(id){
      try{const data=read();if(!data.trips.some(t=>t.id===id))return {ok:false,issue:'missing'};data.trips=data.trips.filter(t=>t.id!==id);commit(data);return {ok:true};}
      catch{return {ok:false,issue:'storage'};}
    }
  };
}
