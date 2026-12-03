import {serializeBackup,parseBackup,previewTransfer,applyTransfer,MAX_BACKUP} from './travel-backup.js';
const $=id=>document.getElementById(id);
let preview=null,sequence=0;
function status(text){$('backup-status').textContent=text;}
function clear(){preview=null;$('backup-preview').hidden=true;}
$('backup-download').addEventListener('click',()=>{
 try{
  const blob=new Blob([serializeBackup(localStorage)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='prikhoperye-travel-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  status('Копия подготовлена. Проверьте, что файл сохранился на устройстве.');
 }catch(e){status('Не удалось создать копию: '+e.message);}
});
$('backup-file').addEventListener('change',async()=>{
 const ticket=++sequence;clear();const file=$('backup-file').files[0];if(!file)return;
 try{
  if(file.size>MAX_BACKUP)throw Error('Файл больше 4 МиБ.');
  const raw=await file.text();if(ticket!==sequence)return;
  preview=previewTransfer(localStorage,parseBackup(raw));
  $('backup-summary').textContent='Избранных мест после объединения: '+preview.favorites+'. Новых копий путешествий: '+preview.added+'. Черновик: '+({unchanged:'без изменений',restored:'будет восстановлен', 'saved-copy':'существующий сохранится, переносимый — отдельной копией'}[preview.draft])+'.';
  $('backup-preview').hidden=false;status('Проверка пройдена. Пока ничего не изменено.');
 }catch(e){if(ticket===sequence){clear();status('Не удалось проверить файл: '+e.message);}}
});
$('backup-apply').addEventListener('click',()=>{
 if(!preview)return;
 try{applyTransfer(localStorage,preview);clear();$('backup-file').value='';status('Данные объединены. Откройте планировщик и проверьте путешествия.');}
 catch(e){clear();$('backup-file').value='';status(e.message);}
});