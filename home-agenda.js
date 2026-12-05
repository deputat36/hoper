// Homepage discovery from the same validated event catalogue as the full agenda.
import catalog from './data/catalog-compact.js?v=compact-1';
import {eventRows,eventDateLabel,validateEvents} from './event-core.js';

export function upcomingHomeEvents(data,places,now=Date.now()){
  validateEvents(data,places);
  return eventRows(data,places).filter(s=>s.status==='scheduled'&&Date.parse(s.start)>now).slice(0,3);
}

const root=document.getElementById('home-agenda');
if(root){
  const list=document.getElementById('home-agenda-list');
  const status=document.getElementById('home-agenda-status');
  const note=document.getElementById('home-agenda-note');
  let data=null,loading=false,loadedAt=0,timer=null,started=false;
  const make=(tag,cls,value)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;return el;};
  function showMessage(message){
    clearTimeout(timer);
    list.replaceChildren();list.hidden=true;note.hidden=true;status.hidden=false;status.textContent=message;
  }
  function card(row){
    const li=make('li'),a=make('a','home-agenda-card');
    a.href='/afisha/#'+encodeURIComponent(row.id);a.dataset.homeEvent=row.id;
    const time=make('time','home-agenda-date');time.dateTime=row.start;
    const label=eventDateLabel(row.start);
    const [day,month,yearWithComma,clock]=label.split(' ');
    time.append(make('strong','',day),make('span','',month),make('span','',clock));
    time.setAttribute('aria-label',label+' местное время');
    // Keep the year available for a session in a later year.
    if(row.start.slice(0,4)!==new Date(Date.now()+3*3600000).toISOString().slice(0,4))time.append(make('span','',yearWithComma.replace(',','')));
    const info=make('span','home-agenda-info');
    info.append(make('span','home-agenda-kind',row.event.kind+(row.event.minimumAge===null?'':' · '+row.event.minimumAge+'+')),
      make('strong','home-agenda-name',row.event.title),
      make('span','home-agenda-venue',row.venue.name+' · '+row.venue.locality),
      make('span','home-agenda-open','Подробнее →'));
    a.append(time,info);li.append(a);return li;
  }
  function render(){
    clearTimeout(timer);
    if(!data)return;
    const now=Date.now(),rows=upcomingHomeEvents(data,catalog,now);
    if(!rows.length){showMessage('В путеводителе пока нет предстоящих событий. Проверьте полную афишу.');return;}
    const active=document.activeElement?.dataset?.homeEvent;
    list.replaceChildren(...rows.map(card));list.hidden=false;note.hidden=false;status.hidden=true;
    if(active)list.querySelector('[data-home-event="'+CSS.escape(active)+'"]')?.focus({preventScroll:true});
    // A started event must not remain a suggestion while the page is open.
    timer=setTimeout(render,Math.min(2147483647,Math.max(1,Date.parse(rows[0].start)-now+20)));
  }
  async function load(){
    if(loading)return;
    loading=true;
    try{
      const response=await fetch('/data/events.json',{cache:'no-cache'});
      if(!response.ok)throw Error('agenda response');
      const next=await response.json();validateEvents(next,catalog);
      data=next;loadedAt=Date.now();render();
    }catch{data=null;showMessage('Не удалось загрузить ближайшие события. Откройте полную афишу.');}
    finally{loading=false;}
  }
  function start(){if(started)return;started=true;void load();}
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();start();}},{rootMargin:'160px'});
    observer.observe(root);
  }else window.addEventListener('load',start,{once:true});
  function refresh(){if(!started)return;if(data)render();if(!data||Date.now()-loadedAt>300000)void load();}
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
}
