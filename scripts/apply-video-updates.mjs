import {readFile,writeFile,rename,unlink} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import current from '../data/videos.js';
import {planVideoUpdates} from '../video-updates.js';
const args=process.argv.slice(2),flags=args.filter(a=>a.startsWith('--')),files=args.filter(a=>!a.startsWith('--'));
if(files.length!==1||flags.some(a=>!['--apply','--allow-publish'].includes(a))){
  console.error('Использование: node scripts/apply-video-updates.mjs файл.json [--apply] [--allow-publish]');process.exit(1);
}
try{
  const patch=JSON.parse(await readFile(files[0],'utf8'));
  const result=planVideoUpdates(patch,current,catalog,{allowPublish:flags.includes('--allow-publish')});
  const apply=flags.includes('--apply');
  console.log(JSON.stringify({mode:apply?'apply':'preview',changes:result.changes,totals:result.report},null,2));
  if(apply&&result.changes.length){
    const target=new URL('../data/videos.js',import.meta.url),tmp=new URL('../data/videos.js.update-'+process.pid+'.tmp',import.meta.url);
    try{await writeFile(tmp,'// Reviewed video catalogue.\nexport default '+JSON.stringify(result.next,null,2)+';\n',{flag:'wx'});await rename(tmp,target);}
    catch(error){await unlink(tmp).catch(()=>{});throw error;}
    console.log('Каталог обновлён. Пересоберите карточки и запустите тесты.');
  }else console.log(apply?'Изменений нет.':'Предпросмотр: каталог не изменён.');
}catch(error){console.error(error.message);process.exitCode=1;}
