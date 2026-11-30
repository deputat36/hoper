export const dayPlanKey='prikhoperye100.trip.days.v1';
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,99}$/.test(id);
const validMinutes=n=>Number.isInteger(n)&&n>=0&&n<=10080;
export function clockMinutes(value){
  if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return null;
  const [h,m]=value.split(':').map(Number);return h*60+m;
}
export function validDayDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const d=new Date(value+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
const defaultSettings=()=>({start:'',end:'',date:'',arrivals:{},breaks:0,road:null,signature:''});
export function createDayPlan(getStorage){
  let boundaries=new Set(),settings=Object.create(null);
  function reload(){
    boundaries=new Set();settings=Object.create(null);
    try{
      const data=JSON.parse(getStorage().getItem(dayPlanKey)||'{}');
      if(Array.isArray(data.boundaries)) boundaries=new Set(data.boundaries.filter(validId));
      for(const [id,d] of Object.entries(data.settings||{})){
        if(!validId(id)||!d||typeof d!=='object')continue;
        const arrivals=Object.fromEntries(Object.entries(d.arrivals||{}).filter(([id,time])=>validId(id)&&clockMinutes(time)!==null));
        settings[id]={date:validDayDate(d.date)?d.date:'',arrivals,start:clockMinutes(d.start)!==null?d.start:'',end:clockMinutes(d.end)!==null?d.end:'',breaks:validMinutes(d.breaks)?d.breaks:0,road:validMinutes(d.road)?d.road:null,signature:typeof d.signature==='string'?d.signature:''};
      }
    }catch{}
  }
  function save(){try{getStorage().setItem(dayPlanKey,JSON.stringify({boundaries:[...boundaries],settings}));}catch{}}
  reload();
  return {reload,
    split(id,enabled){if(!validId(id))return;enabled?boundaries.add(id):boundaries.delete(id);save();},
    hasSplit:id=>boundaries.has(id),
    set(id,field,value,signature=''){
      if(!validId(id))return false;
      if(['start','end'].includes(field)){if(value!==''&&clockMinutes(value)===null)return false;}
      else if(field==='date'){if(value!==''&&!validDayDate(value))return false;}
      else if(field==='breaks'){if(!validMinutes(value))return false;}
      else if(field==='road'){if(value!==null&&!validMinutes(value))return false;}
      else return false;
      const d=settings[id]||defaultSettings();
      d[field]=value;if(field==='road')d.signature=signature;
      settings[id]=d;save();return true;
    },
    setArrival(dayId,stopId,value){
      if(!validId(dayId)||!validId(stopId)||(value!==''&&clockMinutes(value)===null))return false;
      const d=settings[dayId]||defaultSettings();
      if(value==='')delete d.arrivals[stopId];else d.arrivals[stopId]=value;
      settings[dayId]=d;save();return true;
    },
    days(places,visit,{mode='auto',round=false}={}){
      const groups=[];
      for(const p of places){if(!groups.length||boundaries.has(p.id))groups.push([]);groups.at(-1).push(p);}
      return groups.map((stops,i)=>{
        const id=stops[0].id,d=settings[id]||defaultSettings();
        const previous=i?groups[i-1].at(-1).id:null;
        const returns=round&&i===groups.length-1?places[0].id:null;
        const signature=JSON.stringify([previous,stops.map(p=>p.id),returns,mode]);
        const road=d.signature===signature?d.road:null;
        const values=stops.map(p=>visit(p.id).minutes);
        const unknown=values.filter(v=>v===null).length;
        const visits=values.reduce((sum,v)=>sum+(v??0),0);
        const known=visits+d.breaks+(road??0);
        const start=clockMinutes(d.start),end=clockMinutes(d.end);
        const window=start!==null&&end!==null?end-start:null;
        return {id,stops,previous,returns,signature,date:d.date,arrivals:Object.fromEntries(stops.filter(p=>Object.hasOwn(d.arrivals,p.id)).map(p=>[p.id,d.arrivals[p.id]])),start:d.start,end:d.end,breaks:d.breaks,road,visits,unknown,known,complete:unknown===0&&road!==null,window,invalidWindow:window!==null&&window<=0,over:window!==null&&window>0&&known>window};
      });
    }
  };
}
