const input=document.getElementById('geo-query'),select=document.getElementById('geo-region'),count=document.getElementById('geo-count');
const regions=[...document.querySelectorAll('.geo-region')];
const details=[...document.querySelectorAll('.geo-locality')];
const normal=s=>String(s??'').toLocaleLowerCase('ru').replaceAll('ё','е').trim();
for(const name of new Set(details.map(d=>d.dataset.region)))select.add(new Option(name,name));
function apply(){
 const words=normal(input.value).split(/\s+/).filter(Boolean);
 let n=0,p=0;
 for(const d of details){
  const text=normal([d.dataset.region,d.dataset.area,d.dataset.locality,d.querySelector('ul').textContent].join(' '));
  const match=(!select.value||d.dataset.region===select.value)&&words.every(w=>text.includes(w));
  d.hidden=!match;
  if(match){n++;p+=d.querySelectorAll('[data-geo-place]').length;if(words.length)d.open=true;}
 }
 for(const r of regions){for(const a of r.querySelectorAll('.geo-area'))a.hidden=!a.querySelector('.geo-locality:not([hidden])');r.hidden=!r.querySelector('.geo-area:not([hidden])');}
 count.textContent='Территорий: '+n+' · мест: '+p;
}
input.addEventListener('input',apply);select.addEventListener('change',apply);
document.getElementById('geo-filters').hidden=false;
function revealHash(){
 const id=location.hash.slice(1);const d=document.getElementById(id);
 if(d?.classList.contains('geo-locality')){input.value='';select.value='';apply();d.open=true;d.scrollIntoView();}
}
window.addEventListener('hashchange',revealHash);apply();revealHash();
