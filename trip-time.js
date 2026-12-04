import { canNavigate, routePoints } from './trip.js?v=storage-status-1';
export const timeKey='prikhoperye100.trip.time.v1';
// Only explicit editorial duration facts are converted to planning ranges.
// A recommendation remains separate from the visitor's own estimate.
export const recommendations=Object.freeze({
  'hoper-legends-trail':{min:180,max:180,text:'Около 3 часов по оценке заповедника.',source:'hoper-routes'},
  'tour-de-hoper':{min:240,max:240,text:'Около 4 часов по официальному описанию маршрута.',source:'hoper-routes'},
  'hoper-ecosystems-tour':{min:300,max:360,text:'Около 5–6 часов.',source:'hoper-routes'},
  'hoper-russian-desman-trail':{min:120,max:120,text:'Около 2 часов.',source:'hoper-routes'}
});
export const durationSource='https://hoperzap.ru/routes';
const validMinutes=value=>Number.isInteger(value)&&value>=0&&value<=10080;
export function parseMinutes(value) {
  if(typeof value!=='string'||!/^\d{1,5}$/.test(value.trim())) return null;
  const n=Number(value.trim());return validMinutes(n)?n:null;
}
export function createTimeBudget(getStorage) {
  let overrides=Object.create(null),breaks=0,roadOverride=null,roadSignature='';
  function reload(){
    overrides=Object.create(null);breaks=0;roadOverride=null;roadSignature='';
    try{
      const data=JSON.parse(getStorage().getItem(timeKey)||'{}');
      for(const [id,value] of Object.entries(data.visits||{})) if(/^[a-z0-9][a-z0-9-]{0,99}$/.test(id)&&(value===null||validMinutes(value))) overrides[id]=value;
      if(validMinutes(data.breaks)) breaks=data.breaks;
      if(validMinutes(data.road)&&typeof data.roadSignature==='string'){roadOverride=data.road;roadSignature=data.roadSignature;}
    }catch{}
  }
  function save(){try{getStorage().setItem(timeKey,JSON.stringify({visits:overrides,breaks,road:roadOverride,roadSignature}));}catch{}}
  reload();
  return {reload,
    visit(id){
      if(Object.hasOwn(overrides,id)) return {kind:overrides[id]===null?'unknown':'custom',minutes:overrides[id]};
      const r=Object.hasOwn(recommendations,id)?recommendations[id]:null;
      return r?{kind:'recommended',minutes:r.max,recommendation:r}:{kind:'unknown',minutes:null};
    },
    setVisit(id,value){if(!/^[a-z0-9][a-z0-9-]{0,99}$/.test(id)||!(value===null||validMinutes(value))) return false;overrides[id]=value;save();return true;},
    resetVisit(id){delete overrides[id];save();},
    getBreaks:()=>breaks,
    setBreaks(value){if(!validMinutes(value))return false;breaks=value;save();return true;},
    getRoad:signature=>signature===roadSignature?roadOverride:null,
    setRoad(value,signature){if((value!==null&&!validMinutes(value))||typeof signature!=='string')return false;roadOverride=value;roadSignature=signature;save();return true;},
    summary(places,{roadMinutes=null,round=false,signature=''}={}){
      const visits=places.map(p=>this.visit(p.id));
      const unknown=visits.filter(v=>v.minutes===null).length;
      const visitMinutes=visits.reduce((sum,v)=>sum+(v.minutes??0),0);
      // A partial road calculation is never counted as the full journey.
      const allNavigable=places.every(canNavigate);
      const points=routePoints(places,round);
      const noTravel=places.length===1;
      const manual=this.getRoad(signature);
      const calculated=allNavigable&&points.length>=2&&validMinutes(roadMinutes);
      const road=noTravel?0:manual!==null?manual:calculated?roadMinutes:null;
      const roadKind=noTravel?'none':manual!==null?'custom':calculated?'calculated':'unknown';
      return {visitMinutes,unknown,breaks,road,roadKind,knownMinutes:visitMinutes+breaks+(road??0),complete:places.length>0&&unknown===0&&road!==null};
    }
  };
}
export function formatMinutes(n){return n<60?n+' мин':Math.floor(n/60)+' ч'+(n%60?' '+n%60+' мин':'');}
