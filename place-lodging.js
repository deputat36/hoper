import {eligibleLodging} from './features.js?v=insights-v1';

const section=document.querySelector('#lodging-h')?.closest('section');
const entries=section?.querySelectorAll('[data-lodging-id]');
const jump=document.querySelector('.place-sections a[href="#lodging-h"]');

function refreshLodging(){
  if(!entries?.length)return;
  for(const entry of entries){
    if(!entry.hasAttribute('data-secondary-lodging'))continue;
    entry.hidden=!eligibleLodging({id:entry.dataset.lodgingId,category:'leisure'});
  }
  for(const group of section.querySelectorAll('[data-lodging-group]')){
    group.hidden=Array.from(group.querySelectorAll('[data-lodging-id]')).every(entry=>entry.hidden);
  }
  section.hidden=Array.from(entries).every(entry=>entry.hidden);
  if(jump)jump.hidden=section.hidden;
}

refreshLodging();
window.addEventListener('pageshow',refreshLodging);
document.addEventListener('visibilitychange',refreshLodging);
