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
