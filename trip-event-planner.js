import {eventRows,eventDateLabel,validateEvents} from './event-core.js';
import {readTripEvents,changeTripEvent,selectedAppointments,appointmentWarnings} from './trip-events.js?v=session-status-1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const message=r=>r.issue==='full'?'Достигнут лимит событий (40).':'Не удалось сохранить события в браузере.';
const slotLabel=s=>(s.status==='scheduled'?'':'Прежняя дата: ')+eventDateLabel(s.start)+' · местное время';
export function createEventPlanner({catalog,days,visit,onVenue,onChange,onLoaded}){
 const section=document.getElementById('trip-events'),list=document.getElementById('trip-event-list'),status=document.getElementById('trip-event-status');
 const storage=()=>localStorage;
 let rows=null,request=null,failed=false,current=[],issuesById=new Map();
 function refresh(){
  let selection;
  try{selection=readTripEvents(storage);}catch{status.textContent='Не удалось прочитать расписание. Сохранённые данные не изменены.';return;}
  if(!Object.keys(selection).length){current=[];issuesById.clear();list.replaceChildren();status.textContent='Пока нет событий. Выберите мероприятие в афише.';return;}
  if(!rows){
   status.textContent=failed?'Не удалось загрузить афишу. Ваши выбранные события сохранены.':'Загружаем выбранные события…';
   if(!request&&!failed)request=fetch('/data/events.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('agenda');return r.json();}).then(data=>{validateEvents(data,catalog);rows=eventRows(data,catalog);refresh();onLoaded();}).catch(()=>{failed=true;refresh();});
   return;
  }
  current=selectedAppointments(selection,rows);
  const dayList=days();issuesById=new Map(current.map(s=>[s.id,appointmentWarnings(s,current,dayList,visit)]));
  status.textContent='Событий: '+current.length+' · Расписание отдельно от расчёта времени остановок; не складывайте их автоматически.';
  const active=document.activeElement?.dataset?.eventMinutes;
  list.innerHTML=current.map(s=>{
   if(s.missing)return '<li class="trip-day-card"><p>'+esc(s.id)+'</p><p>Запись больше не найдена в афише.</p><button class="button outline" type="button" data-remove-event="'+esc(s.id)+'">Убрать событие</button></li>';
   const scheduled=s.status==='scheduled';
   const addVenue=scheduled&&!dayList.some(d=>d.stops.some(p=>p.id===s.venueId));
   const duration=scheduled?'<p>'+esc(s.sourceMinutes===null?'Время окончания не опубликовано.':'Опубликованная продолжительность: '+s.sourceMinutes+' мин.')+'</p><label>Ваше время (мин, необязательно)<input type="number" min="1" max="10080" step="1" placeholder="Не определено" data-event-minutes="'+esc(s.id)+'" value="'+esc(s.override??'')+'"></label><p class="trip-note">'+esc(s.minutes===null?'Продолжительность не определена':'Для проверки расписания: '+s.minutes+' мин')+'</p>':'';
   const warnings=issuesById.get(s.id).map(w=>'<li>'+esc(w)+'</li>').join('');
   return '<li class="trip-day-card"><p class="guide-list-location">'+esc(slotLabel(s))+'</p><h3><a href="/afisha/#'+esc(s.id)+'">'+esc(s.event.title)+'</a></h3><p><a href="'+esc(s.venue.path)+'">'+esc(s.venue.name)+'</a></p>'+duration+'<ul class="trip-event-warnings">'+warnings+'</ul><div class="guide-actions">'+(addVenue?'<button class="button outline" type="button" data-event-venue-add="'+esc(s.venueId)+'">Добавить площадку в остановки</button>':'')+'<a class="button outline" href="'+esc(s.source.url)+'" target="_blank" rel="noopener noreferrer">'+(scheduled?'Источник / билеты':'Источник')+'</a><button class="button outline" type="button" data-remove-event="'+esc(s.id)+'">Убрать событие</button></div></li>';
  }).join('');
  if(active)list.querySelector('[data-event-minutes="'+CSS.escape(active)+'"]')?.focus({preventScroll:true});
 }
 function changed(result){if(!result.ok){status.textContent=message(result);return;}refresh();onChange();}
 list.addEventListener('click',e=>{
  const remove=e.target.closest('[data-remove-event]'),venue=e.target.closest('[data-event-venue-add]');
  if(remove)changed(changeTripEvent(storage,remove.dataset.removeEvent,'remove'));
  else if(venue){onVenue(venue.dataset.eventVenueAdd);refresh();}
 });
 list.addEventListener('change',e=>{
  const input=e.target.closest('[data-event-minutes]');if(!input)return;
  const value=input.value===''?null:Number(input.value);
  if(input.validity.badInput||!input.validity.valid){status.textContent='Укажите целое число минут от 1 до 10080.';return;}
  changed(changeTripEvent(storage,input.dataset.eventMinutes,'duration',value));
 });
 function printHtml(){
  let selection;try{selection=readTripEvents(storage);}catch{return '<p>Расписание событий не прочитано.</p>';}
  if(!Object.keys(selection).length)return '';
  if(!rows)return '<p>Расписание событий не загружено. Сверьте его в планировщике.</p>';
  return '<section class="trip-print-group"><h2>События в путешествии</h2><p>Продолжительность событий не суммируется автоматически с временем остановок.</p>'+current.map(s=>s.missing?'<p>'+esc(s.id)+' — запись не найдена</p>':'<h3>'+esc(s.event.title+' · '+slotLabel(s))+'</h3><p>'+esc(s.venue.name+(s.status==='scheduled'?' · '+(s.minutes===null?'Продолжительность неизвестна':s.minutes+' мин'):''))+'</p><p>'+esc((issuesById.get(s.id)||[]).join(' · '))+'</p><p><a href="/afisha/#'+esc(s.id)+'">Афиша</a> · <a href="'+esc(s.source.url)+'">Источник</a></p>').join('')+'</section>';
 }
 function copyText(){
  if(!current.length)return '';
  return '\n\nСобытия в путешествии:\n'+current.map(s=>s.missing?s.id+' — запись не найдена':s.event.title+' · '+slotLabel(s)+' · '+s.venue.name+' · '+(s.status==='scheduled'?(s.minutes===null?'продолжительность неизвестна':s.minutes+' мин'):issuesById.get(s.id)[0])).join('\n');
 }
 return {refresh,printHtml,copyText};
}
