const input=document.getElementById('geo-query'),select=document.getElementById('geo-region'),area=document.getElementById('geo-area'),count=document.getElementById('geo-count');
const reset=document.getElementById('geo-reset');
const category=document.getElementById('geo-category');
const regions=[...document.querySelectorAll('.geo-region')];
const details=[...document.querySelectorAll('.geo-locality')];
const normal=s=>String(s??'').toLocaleLowerCase('ru').replaceAll('ё','е').trim();
const ordered=values=>[...new Set(values)].sort((a,b)=>a.localeCompare(b,'ru'));
for(const name of ordered(details.map(d=>d.dataset.region)))select.add(new Option(name,name));

function populateAreas(preferred=area.value){
 area.replaceChildren(new Option('Все районы',''));
 const available=ordered(details.filter(d=>!select.value||d.dataset.region===select.value).map(d=>d.dataset.area));
 for(const name of available)area.add(new Option(name,name));
 area.value=available.includes(preferred)?preferred:'';
}

function apply(){
 const words=normal(input.value).split(/\s+/).filter(Boolean);
 let n=0,p=0;
 for(const d of details){
  const geographicText=normal([d.dataset.region,d.dataset.area,d.dataset.locality].join(' '));
  const inArea=(!select.value||d.dataset.region===select.value)&&(!area.value||d.dataset.area===area.value);
  const links=[...d.querySelectorAll('[data-geo-place]')];
  let matches=0;
  for(const link of links){
   const text=geographicText+' '+normal(link.textContent);
   const match=inArea&&(!category.value||link.closest('li').dataset.geoCategory===category.value)&&words.every(w=>text.includes(w));
   link.closest('li').hidden=!match;
   if(match)matches++;
  }
  d.hidden=matches===0;
  d.querySelector('summary span').textContent=matches===links.length?links.length+' мест':matches+' из '+links.length+' мест';
  const catalogLink=d.querySelector('.geo-locality-body a[href*="near="]');
  if(catalogLink){const url=new URL(catalogLink.href);if(category.value)url.searchParams.set('cat',category.value);else url.searchParams.delete('cat');catalogLink.href=url.pathname+url.search+url.hash;}
  if(matches){n++;p+=matches;if(words.length||category.value)d.open=true;}
 }
 for(const r of regions){for(const a of r.querySelectorAll('.geo-area'))a.hidden=!a.querySelector('.geo-locality:not([hidden])');r.hidden=!r.querySelector('.geo-area:not([hidden])');}
 count.textContent=p?'Территорий: '+n+' · мест: '+p:'Ничего не найдено. Измените запрос или фильтры.';
 reset.disabled=!input.value&&!select.value&&!area.value&&!category.value;
}

function updateUrl(){
 const url=new URL(location.href);
 for(const [key,value] of [['q',input.value.trim()],['region',select.value],['area',area.value],['cat',category.value]]){
  if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
 }
 url.hash='';
 history.replaceState(history.state,'',url);
}
function onChange(){apply();updateUrl();}
function restoreUrl(){
 const params=new URLSearchParams(location.search);
 input.value=params.get('q')||'';
 select.value=params.get('region')||'';
 if(select.selectedIndex<0)select.value='';
 populateAreas(params.get('area')||'');
 category.value=params.get('cat')||'';
 if(category.selectedIndex<0)category.value='';
 apply();
}
input.addEventListener('input',onChange);
select.addEventListener('change',()=>{populateAreas('');onChange();});
area.addEventListener('change',onChange);
category.addEventListener('change',onChange);
reset.addEventListener('click',()=>{input.value='';select.value='';category.value='';populateAreas('');onChange();input.focus();});
document.getElementById('geo-filters').hidden=false;
function revealHash(){
 const d=document.getElementById(location.hash.slice(1));
 if(!d)return;
 if(d.classList.contains('geo-locality')||d.classList.contains('geo-region')){
  input.value='';select.value='';category.value='';populateAreas('');apply();
  // A direct geographic link takes precedence over previously selected filters.
  const url=new URL(location.href);
  for(const key of ['q','region','area','cat'])url.searchParams.delete(key);
  history.replaceState(history.state,'',url);
  if(d.classList.contains('geo-locality'))d.open=true;
  d.scrollIntoView();
 }
}
window.addEventListener('hashchange',revealHash);
window.addEventListener('popstate',()=>{restoreUrl();revealHash();});
restoreUrl();revealHash();
