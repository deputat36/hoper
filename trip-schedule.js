import {clockMinutes} from './trip-days.js?v=2';
// Reviewed projections of exact editorial facts, not live opening status.
export const scheduleEvidence=Object.freeze({
  'tambov-ivanovka-rachmaninov':{fact:'hours',source:'ivanovka-faq',checked:'2026-11-28',url:'https://ivanovka-museum.ru/posetitelyam/chasto-zadavayemyye-voprosy/',text:'Обычно с 10:00 до 18:00, понедельник выходной. С мая по август музей работает ежедневно, по субботам до 21:00.'},
  'varvarino-nature-museum':{fact:'hours',source:'hoper-museum',checked:'2026-11-28',url:'https://hoperzap.ru/museum',text:'Июнь — сентябрь ежедневно 08:00–16:00, перерыв 12:00–13:00. Октябрь — май только по будням.'},
  'novohopersk-museum':{fact:'hours',source:'novohop-hours',checked:'2026-11-28',url:'https://www.novohopmuzei.ru/vremya-raboty',text:'Будни 09:00–18:00, перерыв 12:00–13:00. Группы на выходных принимают по записи.'},
  'balashov-local-museum':{fact:'hours',source:'balashov-museum',checked:'2026-11-28',url:'https://balashovadmin.ru/balashov/afisha/kraevedcheskij-muzej/',text:'По городской афише 09:00–16:00. Понедельник и последняя пятница месяца — выходные.'},
  'lomovskoy-nature-park':{fact:'hours',source:'lomy-park',checked:'2026-11-28',url:'https://www.lomy-park.ru/',text:'На сайте парка указано 09:00–19:00. Работу отдельных программ в ваш день уточняйте отдельно.'},
  'lomovskoy-eco-trail':{fact:'hours',source:'lomy-trail',checked:'2026-11-28',url:'https://ooptvrn.ru/ekomarshruty/ekologicheskaya-tropa-lomovskogo-landshaftno-prirodnogo-parka/',text:'Экотропа по данным Дирекции ООПТ работает с 09:00 до 19:00.'},
  'tour-de-hoper':{fact:'season',source:'hoper-routes',checked:'2026-11-30',url:'https://hoperzap.ru/routes',text:'Май–сентябрь по опубликованному расписанию. Перед выездом уточните фактическое открытие на выбранную дату.'},
  'hoper-ecosystems-tour':{fact:'season',source:'hoper-routes',checked:'2026-11-30',url:'https://hoperzap.ru/routes',text:'Май — сентябрь по программе заповедника.'}
});
export function parseDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const d=new Date(value+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value?d:null;
}
export function assessVisit(place,{date='',arrival='',minutes=null,asOf=new Date().toISOString().slice(0,10)}={}){
  const evidence=Object.hasOwn(scheduleEvidence,place.id)?scheduleEvidence[place.id]:null;
  const warnings=[];
  if(place.access==='booking')warnings.push('Требуется уточнить запись и наличие мест.');
  if(place.access==='restricted')warnings.push('Особый режим посещения: согласуйте доступ.');
  if(place.access==='verify')warnings.push('Условия доступа необходимо уточнить.');
  const planned=parseDate(date),checked=parseDate(evidence?.checked),today=parseDate(asOf);
  if(!evidence){
    if(place.access==='schedule'||place.access==='booking')warnings.push('Структурированное расписание пока не подтверждено.');
    return {evidence,warnings};
  }
  // Old evidence remains visible but cannot trigger a definitive comparison.
  const age=today&&checked?(today-checked)/86400000:Infinity;
  const horizon=planned&&checked?(planned-checked)/86400000:0;
  if(age<0||age>90||horizon>90){warnings.push('Расписание требует повторной проверки на дату поездки.');return {evidence,warnings};}
  if(!planned){warnings.push('Укажите дату дня для проверки расписания.');return {evidence,warnings};}
  const month=planned.getUTCMonth()+1,weekday=planned.getUTCDay(),weekend=weekday===0||weekday===6;
  let intervals=null;
  switch(place.id){
    case 'tambov-ivanovka-rachmaninov':
      if((month<5||month>8)&&weekday===1)warnings.push('По опубликованному расписанию понедельник — выходной.');
      else intervals=[[600,month>=5&&month<=8&&weekday===6?1260:1080]];
      break;
    case 'varvarino-nature-museum':
      if(month>=6&&month<=9)intervals=[[480,720],[780,960]];
      else if(weekend)warnings.push('По опубликованному расписанию в октябре — мае посещение только по будням.');
      else warnings.push('Часы работы в октябре — мае не указаны; уточните время.');
      break;
    case 'novohopersk-museum':
      if(weekend)warnings.push('В выходные по источнику принимают группы по предварительной записи.');
      else intervals=[[540,720],[780,1080]];
      break;
    case 'balashov-local-museum':{
      const later=new Date(planned);later.setUTCDate(later.getUTCDate()+7);
      if(weekday===1||(weekday===5&&later.getUTCMonth()!==planned.getUTCMonth()))warnings.push('По опубликованному расписанию выходной.');
      else intervals=[[540,960]];
      break;
    }
    case 'lomovskoy-nature-park':case 'lomovskoy-eco-trail':intervals=[[540,1140]];break;
    case 'tour-de-hoper':case 'hoper-ecosystems-tour':
      if(month<5||month>9)warnings.push('Дата вне опубликованного сезона (май — сентябрь).');
      break;
  }
  const time=clockMinutes(arrival);
  if(intervals&&time!==null){
    const fits=intervals.some(([from,to])=>time>=from&&time<to&&(minutes===null||time+minutes<=to));
    if(!fits)warnings.push('Запланированное время выходит за опубликованные часы работы или пересекает перерыв.');
    else if(minutes===null)warnings.push('Время окончания посещения неизвестно; проверьте, успеете ли до закрытия.');
  }else if(intervals)warnings.push('Укажите время прибытия для проверки часов работы.');
  return {evidence,warnings};
}
