// Filter only the public catalog already rendered by our own server.
const norm=s=>s.toLocaleLowerCase('ru').replace(/ё/g,'е');
for(const picker of document.querySelectorAll('.catalog-picker')){
 const input=picker.querySelector('.catalog-search'),select=picker.querySelector('.catalog-options');
 if(!input||!select)continue;
 input.addEventListener('input',()=>{
  const terms=norm(input.value).trim().split(/\s+/).filter(Boolean);
  for(const opt of select.options)opt.hidden=!!opt.value&&!opt.selected&&!terms.every(t=>norm(opt.dataset.search||opt.textContent).includes(t));
 });
}

for(const picker of document.querySelectorAll('.link-picker')){
 const input=picker.querySelector('.link-search'),rows=[...picker.querySelectorAll('.link-row')],count=picker.querySelector('.link-count');
 const render=()=>{
  const terms=norm(input.value).trim().split(/\s+/).filter(Boolean);let n=0;
  for(const row of rows){
   const place=row.querySelector('.link-place'),cover=row.querySelector('.link-cover');
   if(!place.checked)cover.checked=false;
   cover.disabled=!place.checked;row.hidden=!place.checked&&!terms.every(t=>norm(row.dataset.search).includes(t));
   if(place.checked)n++;
  }
  count.textContent='Выбрано мест: '+n+' (не более 20)';
 };
 input.addEventListener('input',render);picker.addEventListener('change',render);render();
}
