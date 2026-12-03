import {isUpcoming,occursOnLocalDate} from './event-core.js?v=calendar-date-1';
import {tripEventKey,readTripEvents,changeTripEvent} from './trip-events.js';
const archive=document.getElementById('afisha-archive');
const upcomingList=document.getElementById('afisha-upcoming');
const archiveList=archive?.querySelector('ul');
const empty=document.getElementById('afisha-empty');
const filters=document.getElementById('event-filters');
const count=document.getElementById('event-filter-count');
const keys=['date','scope','venue','kind'].filter(key=>filters?.elements.namedItem(key));
function readFilters(){
 if(!filters)return;
 const params=new URLSearchParams(location.search);
 for(const key of keys){
  const field=filters.elements.namedItem(key),value=params.get(key)??'';
  field.value=key==='date'||[...field.options].some(o=>o.value===value)?value:'';
 }
}
const eventFilterValue=(item,key)=>item.dataset['event'+key[0].toUpperCase()+key.slice(1)];
function matchesFilter(item,key,value){
 return !value||(key==='date'?occursOnLocalDate(fromElement(item),value):value===eventFilterValue(item,key));
}
function filterMatches(item){
 return !filters||keys.every(key=>matchesFilter(item,key,filters.elements.namedItem(key).value));
}
const fromElement=el=>({start:el.dataset.eventStart,end:el.dataset.eventEnd??null,status:el.dataset.eventStatus});
function eventHashTarget(){
 if(!upcomingList||!archiveList||!location.hash)return null;
 let id;
 try{id=decodeURIComponent(location.hash.slice(1));}catch{return null;}
 const target=document.getElementById(id);
 return target?.matches('[data-event-start]')&&(target.parentElement===upcomingList||target.parentElement===archiveList)?target:null;
}
function saveFilters(clearHiddenTarget=false){
 const url=new URL(location.href);
 for(const key of keys){
  const value=filters.elements.namedItem(key).value;
  if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
 }
 // An intentional filter change takes precedence over an old session anchor.
 const target=clearHiddenTarget?eventHashTarget():null;
 if(target&&!filterMatches(target))url.hash='afisha-calendar';
 history.replaceState(null,'',url);
}
// Opening a specific session is an explicit navigation action. Keep compatible
// filters, but remove any that would hide the requested session.
function revealEventTarget(){
 const target=eventHashTarget();
 if(!filters||!target||filterMatches(target))return;
 for(const key of keys){
  const field=filters.elements.namedItem(key);
  if(!matchesFilter(target,key,field.value))field.value='';
 }
 saveFilters();
}
if(filters){
 readFilters();
 revealEventTarget();
 filters.hidden=false;
 filters.addEventListener('change',()=>{saveFilters(true);updateCalendar();});
 filters.addEventListener('reset',e=>{e.preventDefault();for(const key of keys)filters.elements.namedItem(key).value='';saveFilters(true);updateCalendar();});
 window.addEventListener('popstate',()=>{readFilters();revealEventTarget();updateCalendar();openArchiveTarget(true);});
}
function updateCalendar(){
  const now=Date.now();
  if(upcomingList&&archiveList&&empty){
    const all=[...upcomingList.children,...archiveList.children];
    for(const item of all){
      const list=isUpcoming(fromElement(item),now)?upcomingList:archiveList;
      if(item.parentElement===list)continue;
      const next=[...list.children].find(other=>Date.parse(other.dataset.eventStart)>Date.parse(item.dataset.eventStart)||
        (Date.parse(other.dataset.eventStart)===Date.parse(item.dataset.eventStart)&&other.id.localeCompare(item.id)>0));
      list.insertBefore(item,next??null);
    }
    for(const item of all)item.hidden=!filterMatches(item);
    const upcomingCount=[...upcomingList.children].filter(item=>!item.hidden).length;
    const archiveCount=[...archiveList.children].filter(item=>!item.hidden).length;
    archive.hidden=!archiveCount;
    const archivedForDate=Boolean(filters?.elements.namedItem('date')?.value&&archiveCount&&!upcomingCount);
    if(archivedForDate)archive.open=true;
    empty.hidden=Boolean(upcomingCount)||archivedForDate;
    if(count){count.hidden=false;count.textContent='Предстоящих дат: '+upcomingCount+' · В архиве: '+archiveCount;}
    if(!empty.hidden){
      const hasUpcoming=upcomingList.children.length>0;
      empty.textContent=hasUpcoming||filters?.elements.namedItem('date')?.value
        ?'По выбранным фильтрам событий нет. Измените условия или сбросьте фильтры.'
        :'В путеводителе пока нет предстоящих событий. Проверьте афиши площадок.';
    }
    openArchiveTarget();
  }
  for(const block of document.querySelectorAll('[data-event-preview]')){
    const items=[...block.querySelectorAll('[data-event-start]')];
    for(const item of items)item.hidden=!isUpcoming(fromElement(item),now);
    block.querySelector('[data-event-empty]').hidden=items.some(item=>!item.hidden);
  }
  syncEventActions(now);
}
function syncEventActions(now){
 let selected={};try{selected=readTripEvents(()=>localStorage);}catch{}
 for(const item of document.querySelectorAll('[data-event-start]')){
  const id=item.id||item.querySelector('a[href^="/afisha/#"]')?.getAttribute('href')?.slice(9);
  if(!id)continue;
  const eligible=item.dataset.eventStatus==='scheduled'&&Date.parse(item.dataset.eventStart)>now;
  let actions=item.querySelector('[data-event-actions]');
  if(!eligible&&!Object.hasOwn(selected,id)){actions?.remove();continue;}
  if(!actions){
   actions=document.createElement('div');actions.className='guide-actions';actions.dataset.eventActions='';
   const button=document.createElement('button');button.type='button';button.className='button outline';button.dataset.eventToggle=id;
   const link=document.createElement('a');link.href='/#planner';link.textContent='Моё путешествие';link.className='button outline';
   const message=document.createElement('span');message.setAttribute('role','status');
   actions.append(button,link,message);item.lastElementChild.append(actions);
   button.addEventListener('click',()=>{
    let before;try{before=readTripEvents(()=>localStorage);}catch{message.textContent='Браузер заблокировал сохранение события.';return;}
    const remove=Object.hasOwn(before,id);
    if(!remove&&!(item.dataset.eventStatus==='scheduled'&&Date.parse(item.dataset.eventStart)>Date.now())){message.textContent='Дата уже наступила или изменилась.';return;}
    const r=changeTripEvent(()=>localStorage,id,remove?'remove':'add');
    if(r.ok){message.textContent=remove?'Событие убрано.':'Событие добавлено.';syncEventActions(Date.now());}
    else message.textContent=r.issue==='full'?'Лимит 40 событий.':'Не удалось сохранить событие.';
   });
  }
  const button=actions.querySelector('button'),marked=Object.hasOwn(selected,id);
  button.textContent=marked?'В путешествии — убрать':'В путешествие';
  button.setAttribute('aria-pressed',String(marked));
 }
}
window.addEventListener('storage',e=>{if(e.key===tripEventKey)syncEventActions(Date.now());});
function openArchiveTarget(focus=false){
  const target=eventHashTarget();
  if(!target||target.hidden)return;
  if(archiveList.contains(target))archive.open=true;
  if(focus){
    target.tabIndex=-1;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center'});
  }
}
updateCalendar();
window.addEventListener('pageshow',()=>{readFilters();revealEventTarget();updateCalendar();openArchiveTarget(true);});
window.addEventListener('hashchange',()=>{revealEventTarget();updateCalendar();openArchiveTarget(true);});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateCalendar();});
