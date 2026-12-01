import {isUpcoming} from './event-core.js';
const archive=document.getElementById('afisha-archive');
const upcomingList=document.getElementById('afisha-upcoming');
const archiveList=archive?.querySelector('ul');
const empty=document.getElementById('afisha-empty');
const fromElement=el=>({start:el.dataset.eventStart,end:el.dataset.eventEnd??null,status:el.dataset.eventStatus});
function updateCalendar(){
  const now=Date.now();
  if(upcomingList&&archiveList&&empty){
    const all=[...upcomingList.children,...archiveList.children].sort((a,b)=>Date.parse(a.dataset.eventStart)-Date.parse(b.dataset.eventStart)||a.id.localeCompare(b.id));
    for(const item of all)(isUpcoming(fromElement(item),now)?upcomingList:archiveList).append(item);
    archive.hidden=!archiveList.childElementCount;
    empty.hidden=Boolean(upcomingList.childElementCount);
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
  if(target&&archiveList.contains(target)){archive.open=true;}
}
updateCalendar();
window.addEventListener('pageshow',updateCalendar);
window.addEventListener('hashchange',openArchiveTarget);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateCalendar();});
