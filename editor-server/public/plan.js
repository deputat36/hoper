// Route stop controls only affect the private draft form.
const stops=document.querySelector('#route-stops'),template=document.querySelector('#route-stop-template');
if(stops&&template){
 document.querySelector('#add-route-stop').addEventListener('click',()=>{
  if(stops.children.length>=30)return;
  stops.append(template.content.cloneNode(true));
 });
 stops.addEventListener('click',e=>{
  const button=e.target.closest('button'),row=button?.closest('.route-stop');
  if(!row)return;
  if(button.hasAttribute('data-remove-stop'))row.remove();
  else if(button.dataset.move==='up'&&row.previousElementSibling)stops.insertBefore(row,row.previousElementSibling);
  else if(button.dataset.move==='down'&&row.nextElementSibling)stops.insertBefore(row.nextElementSibling,row);
 });
 stops.addEventListener('input',e=>{
  if(!e.target.matches('.catalog-search'))return;
  const picker=e.target.closest('.catalog-picker'),select=picker.querySelector('.catalog-options');
  const norm=s=>s.toLocaleLowerCase('ru').replace(/ё/g,'е');
  const terms=norm(e.target.value).trim().split(/\s+/).filter(Boolean);
  for(const opt of select.options)opt.hidden=!!opt.value&&!opt.selected&&!terms.every(t=>norm(opt.dataset.search||opt.textContent).includes(t));
 });
}
