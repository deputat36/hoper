import {parseVkVideoSource,validateVideoCatalog} from './vk-videos.js';
const fields=['title','description','source','contributorId','placeIds','routeIds','order','published'];
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const identity=source=>{const p=parseVkVideoSource(source);return p.oid+'_'+p.id;};
export function videoChange(before,input,reviewed=false){
  if(!before)throw Error('Запись не найдена.');
  const after={...before,...Object.fromEntries(fields.map(k=>[k,input[k]]))};
  return {id:before.id,before,after,reviewed:reviewed===true};
}
export function planVideoUpdates(patch,current,catalog,{allowPublish=false}={}){
  validateVideoCatalog(current,catalog.places,catalog.routes);
  if(patch?.format!=='prikhoperye-video-updates-v1'||!Array.isArray(patch.changes)||patch.changes.length>5000)throw Error('Неверный формат пакета изменений.');
  const originals=new Map(current.videos.map(v=>[v.id,v])),updates=new Map(),changes=[];
  for(const change of patch.changes){
    const {id,before,after,reviewed}=change??{};
    const original=originals.get(id);
    if(!original||updates.has(id))throw Error('Неизвестный или повторяющийся ID: '+id);
    if(canonical(original)!==canonical(before))throw Error(id+': запись уже изменилась. Подготовьте обновление заново.');
    if(!after||after.id!==id||typeof reviewed!=='boolean')throw Error(id+': некорректное обновление.');
    const next={...original,...Object.fromEntries(fields.map(k=>[k,after[k]]))};
    if(canonical(next)!==canonical(after))throw Error(id+': изменены недопустимые поля.');
    if(identity(original.source)!==identity(next.source))throw Error(id+': нельзя заменять видео другим; добавьте отдельную запись.');
    if(canonical(original)!==canonical(next)){
      if(next.published&&(!reviewed||!allowPublish))throw Error(id+': опубликованные изменения требуют проверки и --allow-publish.');
      changes.push({id,before:original,after:next,reviewed});
    }
    updates.set(id,next);
  }
  const next={...current,videos:current.videos.map(v=>updates.get(v.id)||v)};
  const report=validateVideoCatalog(next,catalog.places,catalog.routes);
  return {next,changes,report};
}
