import {isUpcoming} from './event-core.js';
const archive=document.getElementById('afisha-archive');
const upcomingList=document.getElementById('afisha-upcoming');
const archiveList=archive?.querySelector('ul');
const empty=document.getElementById('afisha-empty');
const filters=document.getElementById('event-filters');
const count=document.getElementById('event-filter-count');
const keys=['scope','venue','kind'];
function readFilters(){
 if(!filters)return;
 const params=new URLSearchParams(location.search);
 for(const key of keys){
  const field=filters.elements.namedItem(key),value=params.get(key)??'';
  field.value=[...field.options].some(o=>o.value===value)?value:'';
 }
}
function filterMatches(item){return !filters||keys.every(key=>!filters.elements.namedItem(key).value||filters.elements.namedItem(key).value===item.dataset['event'+key[0].toUpperCase()+key.slice(1)]);}
function saveFilters(){
 const url=new URL(location.href);
 for(const key of keys){
  const value=filters.elements.namedItem(key).value;
  if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
 }
 history.replaceState(null,'',url);
}
if(filters){
 readFilters();
 filters.hidden=false;
 filters.addEventListener('change',()=>{saveFilters();updateCalendar();});
 filters.addEventListener('reset',e=>{e.preventDefault();for(const key of keys)filters.elements.namedItem(key).value='';saveFilters();updateCalendar();});
 window.addEventListener('popstate',()=>{readFilters();updateCalendar();});
}
const fromElement=el=>({start:el.dataset.eventStart,end:el.dataset.eventEnd??null,status:el.dataset.eventStatus});
function updateCalendar(){
  const now=Date.now();
  if(upcomingList&&archiveList&&empty){
    const all=[...upcomingList.children,...archiveList.children].sort((a,b)=>Date.parse(a.dataset.eventStart)-Date.parse(b.dataset.eventStart)||a.id.localeCompare(b.id));
    for(const item of all)(isUpcoming(fromElement(item),now)?upcomingList:archiveList).append(item);
    for(const item of all)item.hidden=!filterMatches(item);
    const upcomingCount=[...upcomingList.children].filter(item=>!item.hidden).length;
    const archiveCount=[...archiveList.children].filter(item=>!item.hidden).length;
    archive.hidden=!archiveCount;
    empty.hidden=Boolean(upcomingCount);
    if(count){count.hidden=false;count.textContent='Предстоящих дат: '+upcomingCount+' · В архиве: '+archiveCount;}
    if(empty&&!upcomingCount)empty.textContent='По выбранным условиям новых дат пока нет. Измените фильтры или уточните афишу площадки.';
    openArchiveTarget();
  }
  for(const block of document.querySelectorAll('[data-event-preview]')){
    const items=[...block.querySelectorAll('[data-event-start]')];
    for(const item of items)item.hidden=!isUpcoming(fromElement(item),now);
    block.querySelector('[data-event-empty]').hidden=items.some(item=>!item.hidden);
  }
}
function openArchiveTarget(){
  if(!archiveList||!location.hash)return;
  let id;
  try{id=decodeURIComponent(location.hash.slice(1));}catch{return;}
  const target=document.getElementById(id);
  if(target&&archiveList.contains(target)&&!target.hidden){archive.open=true;}
}
updateCalendar();
window.addEventListener('pageshow',updateCalendar);
window.addEventListener('hashchange',openArchiveTarget);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateCalendar();});
