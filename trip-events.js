// Appointments are independent of geographical stops. Never invent durations or coordinates.
export const tripEventKey='prikhoperye100.trip.events.v1';
export const eventLimit=40;
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,119}$/.test(id);
const validDuration=n=>n===null||Number.isInteger(n)&&n>=1&&n<=10080;
export function validateEventSelection(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length>eventLimit)throw Error('Invalid event selection');
 for(const [id,n] of Object.entries(value))if(!validId(id)||!validDuration(n))throw Error('Invalid event selection');
 return value;
}
export function readTripEvents(storage){
 const raw=storage().getItem(tripEventKey);
 return validateEventSelection(raw===null?{}:JSON.parse(raw));
}
export function changeTripEvent(storage,id,action,value=null){
 try{
  if(!validId(id)||!validDuration(value))return {ok:false,issue:'invalid'};
  const before=readTripEvents(storage),after={...before};
  if(action==='remove')delete after[id];
  else if(action==='add'){if(!Object.hasOwn(after,id)){if(Object.keys(after).length>=eventLimit)return {ok:false,issue:'full'};after[id]=null;}}
  else if(action==='duration'&&Object.hasOwn(after,id))after[id]=value;
  else return {ok:false,issue:'invalid'};
  if(Object.keys(after).length)storage().setItem(tripEventKey,JSON.stringify(after));else storage().removeItem(tripEventKey);
  return {ok:true};
 }catch{return {ok:false,issue:'storage'};}
}
export function selectedAppointments(selection,rows){
 const byId=new Map(rows.map(s=>[s.id,s]));
 return Object.entries(selection).map(([id,override])=>{
  const s=byId.get(id);
  if(!s)return {id,missing:true,minutes:override,override};
  const sourceMinutes=s.end===null?null:Math.ceil((Date.parse(s.end)-Date.parse(s.start))/60000);
  // A personal estimate cannot shorten a published time interval.
  const minutes=sourceMinutes===null?override:Math.max(sourceMinutes,override??0);
  return {...s,minutes,override,sourceMinutes};
 }).sort((a,b)=>(a.missing?Infinity:Date.parse(a.start))-(b.missing?Infinity:Date.parse(b.start))||a.id.localeCompare(b.id));
}
function stamp(day,clock,offset){return Date.parse(day+'T'+clock+':00'+offset);}
export function appointmentWarnings(row,appointments,days,visit,now=Date.now()){
 if(row.missing)return ['Запись больше не найдена в афише. Проверьте её или удалите из плана.'];
 const issues=[],start=Date.parse(row.start),end=row.minutes===null?null:start+row.minutes*60000,date=row.start.slice(0,10),offset=row.start.slice(-6);
 if(row.status!=='scheduled')issues.push(row.status==='cancelled'?'Мероприятие отменено.':'Мероприятие перенесено; уточните новую дату.');
 else if(start<=now)issues.push('Дата начала уже наступила; уточните актуальность.');
 if(row.minutes===null)issues.push('Продолжительность неизвестна; задайте свою оценку при необходимости.');
 for(const other of appointments){
  if(other.id===row.id||other.missing||other.status!=='scheduled'||row.status!=='scheduled')continue;
  const a=Date.parse(other.start),b=other.minutes===null?null:a+other.minutes*60000;
  if(start===a||(a>start&&end!==null&&a<end)||(a<start&&b!==null&&start<b))issues.push('Пересечение с событием «'+other.event.title+'».');
  else if(row.start.slice(0,10)===other.start.slice(0,10)&&(end===null&&a>start||b===null&&a<start))issues.push('Без продолжительности нельзя проверить интервал между событиями.');
 }
 const day=days.find(d=>d.stops.some(p=>p.id===row.venueId)&&d.date===date);
 const venueDay=days.find(d=>d.stops.some(p=>p.id===row.venueId));
 if(!venueDay)issues.push('Площадка ещё не добавлена в остановки маршрута.');
 else if(!day)issues.push(venueDay.date?'Дата остановки отличается от даты события.':'Укажите дату дня с этой площадкой в плане по дням.');
 if(day){
  if(day.start&&start<stamp(date,day.start,offset))issues.push('Событие начинается до начала запланированного дня.');
  if(day.end&&(start>=stamp(date,day.end,offset)||end!==null&&end>stamp(date,day.end,offset)))issues.push('Событие выходит за пределы запланированного дня.');
  const pos=day.stops.findIndex(p=>p.id===row.venueId);
  const ownArrival=day.arrivals?.[row.venueId];
  if(ownArrival&&stamp(date,ownArrival,offset)>start)issues.push('Запланированное прибытие на площадку позже начала события.');
  for(let i=0;i<pos;i++){
   const p=day.stops[i],arrival=day.arrivals?.[p.id],v=visit(p.id).minutes;
   if(arrival&&v!==null&&stamp(date,arrival,offset)+v*60000>=start)issues.push('Предыдущая остановка «'+p.name+'» не оставляет времени до начала события.');
  }
  if(pos>0)issues.push('Время отдельных переездов не рассчитано: проверьте, успеете ли к началу.');
 }
 return [...new Set(issues)];
}
