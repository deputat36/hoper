import {featureState} from './features.js?v=insights-v1';
export const expenseKey='prikhoperye100.trip.expenses.v1';
export const expenseCategories=Object.freeze({food:'Питание',stay:'Проживание вне остановок',rental:'Аренда оборудования',entertainment:'Дополнительные развлечения',other:'Прочие расходы',reserve:'Резерв'});
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,99}$/.test(id);
const validAmount=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000;
export function parseExpense(value){
  if(typeof value!=='string')return null;
  const text=value.trim().replace(',','.');
  if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(text))return null;
  const [whole,fraction='']=text.split('.');
  const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  return validAmount(n)?n:null;
}
export function formatExpense(n){return new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:n%100?2:0,maximumFractionDigits:2}).format(n/100);}
export function createExpenses(getStorage,{freeEntry=id=>featureState(id,'free_entry')}={}){
  let visits=Object.create(null),extras=Object.create(null);
  function reload(){
    visits=Object.create(null);extras=Object.create(null);
    try{
      const data=JSON.parse(getStorage().getItem(expenseKey)||'{}');
      for(const [id,value] of Object.entries(data.visits||{}))if(validId(id)&&(value===null||validAmount(value)))visits[id]=value;
      for(const [key,value] of Object.entries(data.extras||{}))if(Object.hasOwn(expenseCategories,key)&&validAmount(value))extras[key]=value;
    }catch{}
  }
  function save(nextVisits,nextExtras){
    try{getStorage().setItem(expenseKey,JSON.stringify({visits:nextVisits,extras:nextExtras}));visits=nextVisits;extras=nextExtras;return true;}catch{return false;}
  }
  function visit(id){
    if(Object.hasOwn(visits,id))return {amount:visits[id],kind:visits[id]===null?'unknown':'custom'};
    const fact=freeEntry(id);
    return fact?.state==='reported'&&fact.value===true&&!fact.condition?{amount:0,kind:'free',evidence:fact.evidence}:{amount:null,kind:'unknown'};
  }
  reload();
  return {reload,visit,
    setVisit(id,value){if(!validId(id)||!(value===null||validAmount(value)))return false;return save({...visits,[id]:value},extras);},
    resetVisit(id){const next={...visits};delete next[id];return save(next,extras);},
    extra(key){return Object.hasOwn(extras,key)?extras[key]:null;},
    setExtra(key,value){if(!Object.hasOwn(expenseCategories,key)||!(value===null||validAmount(value)))return false;const next={...extras};if(value===null)delete next[key];else next[key]=value;return save(visits,next);},
    summary(places){
      const rows=places.map(p=>({id:p.id,name:p.name,...visit(p.id)})).filter(r=>r.amount!==null);
      const additional=Object.entries(expenseCategories).filter(([key])=>Object.hasOwn(extras,key)).map(([key,name])=>({key,name,amount:extras[key]}));
      return {rows,additional,count:rows.length+additional.length,total:[...rows,...additional].reduce((s,r)=>s+r.amount,0)};
    }
  };
}
