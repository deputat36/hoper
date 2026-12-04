import { canNavigate,navigationLabel } from './trip.js?v=storage-status-1';
import { formatMinutes } from './trip-time.js?v=module-unify-1';
const access={outdoor:'Под открытым небом',schedule:'По расписанию',booking:'По записи',restricted:'Особый режим',verify:'Доступ уточнить'};
const duration=v=>v===null?'Не определено':formatMinutes(v);
const url=(value,origin)=>{try{const u=new URL(value,origin);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}};
export function buildPrintPlan({places,visit,budget,days=null,round=false,mode='auto',origin}){
  let index=0;
  const stop=p=>{
    const v=visit(p.id);
    return {number:++index,id:p.id,name:p.name,address:[p.region,p.locality,p.address].filter(Boolean).join(', '),
      description:p.lead||p.intro||'',see:p.see||'',visit:p.visit||'',access:access[p.access]||'Доступ уточнить',
      navigation:navigationLabel(p),coordinates:canNavigate(p)?p.lat+', '+p.lon:null,
      minutes:duration(v.minutes),timeKind:v.kind==='recommended'?'Рекомендация':v.kind==='custom'?'Ваше время':'Не определено',
      card:p.path?url(p.path,origin):'',official:p.official?url(p.official,origin):''};
  };
  const groups=days?days.map((d,i)=>({title:'День '+(i+1),stops:d.stops.map(stop),start:d.start,end:d.end,
    road:duration(d.road),breaks:duration(d.breaks),known:duration(d.known),complete:d.complete,
    warnings:[d.unknown?'Не задано время посещения: '+d.unknown:'',d.road===null?'Время дороги неизвестно':'',
      d.invalidWindow?'Конец дня должен быть позже начала':'',d.over?'Учтённое время превышает дневное окно':'',
      d.previous?'Учтите переезд от предыдущей остановки':'',d.returns?'Учтите возврат к начальной остановке':''].filter(Boolean)})):
    [{title:'Остановки маршрута',stops:places.map(stop),start:'',end:'',road:duration(budget.road),breaks:duration(budget.breaks),
      known:duration(budget.knownMinutes),complete:budget.complete,warnings:[budget.unknown?'Не задано время посещения: '+budget.unknown:'',
        budget.road===null?'Время дороги неизвестно':''].filter(Boolean)}];
  const known=days?days.reduce((s,d)=>s+d.known,0):budget.knownMinutes;
  return {groups,round,mode:mode==='pd'?'Пешком':'На машине',count:places.length,dayMode:Boolean(days),
    known:duration(known),complete:groups.length>0&&groups.every(g=>g.complete),
    returnTo:round&&places.length?places[0].name:'',origin:url('/',origin)};
}
