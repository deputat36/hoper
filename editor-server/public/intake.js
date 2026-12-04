// Client-side feedback only. The PHP server independently checks every upload.
const form=document.querySelector('#intake-form');
if(form){
 const input=form.querySelector('input[type=file]'),summary=document.querySelector('#upload-summary');
 const mib=1024*1024;
 function validate(){
  const files=[...input.files],bytes=files.reduce((sum,f)=>sum+f.size,0);
  let error='';
  if(files.length>10)error='Выбрано больше 10 фото. Разделите загрузку на несколько партий.';
  else if(files.some(f=>f.size===0||f.size>15*mib))error='Один из файлов пустой или больше 15 МБ.';
  else if(bytes>60*mib)error='Общий объём больше 60 МБ.';
  input.setCustomValidity(error);
  summary.textContent=error||(files.length?'Выбрано '+files.length+' фото · '+(bytes/mib).toFixed(1)+' МБ.':'');
  summary.className=error?'error':'muted';
 }
 input.addEventListener('change',validate);
 const submit=form.querySelector('button[type=submit]');
 let sending=false;
 form.addEventListener('submit',e=>{
  if(sending){e.preventDefault();return;}
  validate();
  if(!input.checkValidity()){e.preventDefault();input.reportValidity();return;}
  sending=true;
  if(submit)submit.disabled=true;
  summary.textContent='Материалы отправляются. Не закрывайте страницу и не нажимайте повторно.';
 });
 window.addEventListener('pageshow',()=>{sending=false;if(submit)submit.disabled=false;validate();});
 validate();
}
