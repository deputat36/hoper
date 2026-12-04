import {labels,singular,preparePortalIndex,searchPortal,archived} from './search-portal-core.js?v=filter-browse-1';
const form=document.getElementById('portal-search-form'),input=document.getElementById('portal-query'),kind=document.getElementById('portal-kind'),archive=document.getElementById('portal-archive'),results=document.getElementById('portal-results'),status=document.getElementById('portal-status'),more=document.getElementById('portal-more');
let index,limit=30;
const savedLimit=()=>Number.isSafeInteger(history.state?.portalLimit)&&history.state.portalLimit>=30&&history.state.portalLimit%30===0?history.state.portalLimit:30;
function read(){
 const p=new URLSearchParams(location.search);
 input.value=(p.get('q')||'').slice(0,120);kind.value=Object.hasOwn(labels,p.get('kind'))?p.get('kind'):'';archive.checked=p.get('archive')==='1';
}
function sync(){
 const url=new URL(location.href),q=input.value.trim();
 for(const [key,value] of [['q',q],['kind',kind.value],['archive',archive.checked?'1':'']])if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
 // Explicit search/filter changes are navigable history entries. Repeating
 // the same search resets pagination without adding a duplicate entry.
 if(url.href!==location.href)history.pushState({portalLimit:limit},'',url);
 else history.replaceState({...history.state,portalLimit:limit},'',url);
}
function node(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function render(){
 if(!index)return;
 const q=input.value.trim(),r=searchPortal(index,{q,kind:kind.value,includeArchive:archive.checked});
 results.replaceChildren();
 if(!q&&!kind.value){status.textContent='Введите название или выберите тип результата.';more.hidden=true;return;}
 status.textContent=r.guidance||(r.rows.length?(r.approximate?'Возможно, вы имели в виду: ':'Найдено: ')+r.rows.length:(!q?'В этом разделе пока нет подходящих записей. Выберите другой тип или, для событий, включите архив.':'Ничего не найдено. Попробуйте другое название, уберите фильтр или включите архив событий.'));
 if(r.calendarDates){
  const calendarLink=node('a','Открыть афишу');
  calendarLink.href=r.calendarDates.length===1?'/afisha/?date='+encodeURIComponent(r.calendarDates[0])+'#afisha-calendar':'/afisha/';
  status.append(' ',calendarLink);
 }
 const fragment=document.createDocumentFragment();
 for(const row of r.rows.slice(0,limit)){
  const li=node('li',null,'guide-list-item portal-result'),content=node('div'),label=node('p',singular[row.kind]+(archived(row)?' · Архив':''),'guide-list-location');
  const h=node('h3'),link=node('a',row.name);link.href=row.kind==='event'&&r.calendarDates?.length===1?'/afisha/?date='+encodeURIComponent(r.calendarDates[0])+row.path.slice('/afisha/'.length):row.path;
  if(row.kind==='event'&&row.context)link.setAttribute('aria-label',row.name+' — '+row.context);
  h.append(link);
  content.append(label,h);
  if(row.context)content.append(node('p',row.context,'portal-context'));
  if(row.summary)content.append(node('p',row.summary));
  if(row.mapPlace){
   const mapLink=node('a','На карте','button outline portal-map-link');
   const params=new URLSearchParams({view:'map','map-place':row.mapPlace});
   mapLink.href='/?'+params;
   mapLink.setAttribute('aria-label','Показать на карте — '+row.name);
   content.append(mapLink);
  }
  li.append(content);fragment.append(li);
 }
 results.append(fragment);
 more.hidden=r.rows.length<=limit;
}
read();limit=savedLimit();
status.textContent='Поиск загружается. Пока можно перейти в нужный раздел ниже.';
form.addEventListener('submit',e=>{e.preventDefault();limit=30;sync();render();});
kind.addEventListener('change',()=>{limit=30;sync();render();});
archive.addEventListener('change',()=>{limit=30;sync();render();});
more.addEventListener('click',()=>{limit+=30;history.replaceState({...history.state,portalLimit:limit},'');render();});
window.addEventListener('popstate',()=>{read();limit=savedLimit();render();});
try{
 const {default:rows}=await import('./data/search-index.js?v=0c2b9655d2d1bb4f5de6cbdfb2e8bbb6431370b1');
 index=preparePortalIndex(rows);render();form.hidden=false;
}catch{
 index=null;form.hidden=true;more.hidden=true;results.replaceChildren();
 status.textContent='Поисковый индекс не загрузился. Воспользуйтесь ссылками на разделы ниже или обновите страницу.';
}
