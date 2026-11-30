const input=document.getElementById('geo-query'),select=document.getElementById('geo-region'),count=document.getElementById('geo-count');
const regions=[...document.querySelectorAll('.geo-region')];
const details=[...document.querySelectorAll('.geo-locality')];
const normal=s=>String(s??'').toLocaleLowerCase('ru').replaceAll('ё','е').trim();
for(const name of new Set(details.map(d=>d.dataset.region)))select.add(new Option(name,name));
function apply(){
 const words=normal(input.value).split(/\s+/).filter(Boolean);
 let n=0,p=0;
 for(const d of details){
  const geographicText=normal([d.dataset.region,d.dataset.area,d.dataset.locality].join(' '));
  const inRegion=!select.value||d.dataset.region===select.value;
  const links=[...d.querySelectorAll('[data-geo-place]')];
  let matches=0;
  for(const link of links){
   const text=geographicText+' '+normal(link.textContent);
   const match=inRegion&&words.every(w=>text.includes(w));
   link.closest('li').hidden=!match;
   if(match)matches++;
  }
  d.hidden=matches===0;
  d.querySelector('summary span').textContent=matches===links.length?links.length+' мест':matches+' из '+links.length+' мест';
  if(matches){n++;p+=matches;if(words.length)d.open=true;}
 }
 for(const r of regions){for(const a of r.querySelectorAll('.geo-area'))a.hidden=!a.querySelector('.geo-locality:not([hidden])');r.hidden=!r.querySelector('.geo-area:not([hidden])');}
 count.textContent=p?'Территорий: '+n+' · мест: '+p:'Ничего не найдено. Измените запрос или выберите другую область.';
}
input.addEventListener('input',apply);select.addEventListener('change',apply);
document.getElementById('geo-filters').hidden=false;
function revealHash(){
 const id=location.hash.slice(1);const d=document.getElementById(id);
 if(d?.classList.contains('geo-locality')){input.value='';select.value='';apply();d.open=true;d.scrollIntoView();}
}
window.addEventListener('hashchange',revealHash);apply();revealHash();
