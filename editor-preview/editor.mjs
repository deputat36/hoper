import{categories,regions,accesses,fields,parseCatalog,findPlaces,buildPatch}from'./core.mjs';
const $=id=>document.getElementById(id);
const edit=$('edit'), intake=$('intake');
let snapshot=null,mode='edit',chosen=null,records=[],dbPromise,loading=false;
const MAX_FILE=15*1024*1024,MAX_BATCH=60*1024*1024;
const types=['image/jpeg','image/png','image/webp'];
const setStatus=(id,text,error=false)=>{const el=$(id);el.textContent=text;el.classList.toggle('error',error)};
const fill=(select,items)=>{select.replaceChildren(...items.map(([value,label])=>new Option(label,value)))};
const localDate=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
fill(edit.elements.category,Object.entries(categories));fill(edit.elements.region,regions.map(x=>[x,x]));fill(edit.elements.access,Object.entries(accesses));fill(edit.elements.field,Object.entries(fields));
function panel(which){$('places-panel').hidden=which!=='places';$('inbox-panel').hidden=which!=='inbox';for(const name of ['places','inbox'])$('nav-'+name).classList.toggle('selected',which===name)}
$('nav-places').onclick=()=>panel('places');$('nav-inbox').onclick=()=>panel('inbox');
$('query').oninput=renderResults;$('new').onclick=()=>openEditor(null);$('reload').onclick=load;
edit.elements.category.onchange=()=>$('lodging').hidden=edit.elements.category.value!=='stay';
edit.elements.field.onchange=renderOld;
$('attach').onclick=()=>{panel('inbox');if(chosen)intake.elements.placeId.value=chosen.id;intake.elements.note.focus()};
function renderResults(){
 const container=$('results');container.replaceChildren();if(!snapshot)return;
 const list=findPlaces(snapshot.places,$('query').value);
 const caption=document.createElement('p');caption.textContent='Найдено: '+list.length+' (показано до 50)';container.append(caption);
 for(const p of list.slice(0,50)){const b=document.createElement('button');b.type='button';b.textContent=p.name;const s=document.createElement('small');s.textContent=[p.locality,p.address].filter(Boolean).join(' · ');b.append(s);b.onclick=()=>openEditor(p);container.append(b)}
}
function openEditor(p){
 if(!snapshot)return;edit.reset();chosen=p;mode=p?'edit':'new';edit.hidden=false;$('new-fields').hidden=!!p;$('lodging').hidden=true;$('edit-title').textContent=p?p.name:'Новое место';
 const link=$('public-link');link.hidden=!p;if(p)link.href='https://prikhoperye.tosborisoglebsk.ru/mesta/'+encodeURIComponent(p.id)+'/';
 edit.elements.checked.value=localDate();setStatus('edit-status','');renderOld();edit.scrollIntoView({block:'start',behavior:'smooth'});
}
function renderOld(){const old=chosen&&snapshot?.visits.places?.[chosen.id]?.facts?.[edit.elements.field.value];$('old').hidden=!old;$('old').textContent=old?'Сейчас на сайте: '+old.text:''}
async function request(url){const res=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});if(!res.ok)throw Error('GitHub: HTTP '+res.status);return res}
async function load(){
 if(loading)return;loading=true;$('new').disabled=true;$('reload').disabled=true;
 setStatus('connection','Читаем актуальную версию…');
 try{
  const c=await(await request('https://api.github.com/repos/deputat36/hoper/commits/main')).json();
  if(!/^[a-f0-9]{40}$/.test(c.sha))throw Error('Не удалось определить версию');
  const root='https://raw.githubusercontent.com/deputat36/hoper/'+c.sha+'/data/';
  const [catalog,visits]=await Promise.all([(await request(root+'catalog.js')).text().then(parseCatalog),(await request(root+'place-visits.json')).json()]);
  if(!visits.places||!visits.sources)throw Error('Неизвестный формат сведений');
  snapshot={base:c.sha,places:catalog.places,visits};edit.hidden=true;chosen=null;renderResults();
  setStatus('connection',catalog.places.length+' мест · '+c.sha.slice(0,8));
  refreshPlaceSelect();$('new').disabled=false;
 }catch(e){setStatus('connection','Не удалось обновить каталог: '+e.message,true);if(snapshot)$('new').disabled=false}
 finally{loading=false;$('reload').disabled=false}
}
function refreshPlaceSelect(){
 const previous=intake.elements.placeId.value;
 const values=[['','Место ещё не определено'],...(snapshot?.places||[]).map(p=>[p.id,p.name+' · '+p.locality])];
 fill(intake.elements.placeId,values);if(values.some(x=>x[0]===previous))intake.elements.placeId.value=previous;
}
function download(name,blob){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function saveJson(name,value){download(name,new Blob([JSON.stringify(value,null,2)],{type:'application/json'}))}
edit.onsubmit=e=>{
 e.preventDefault();try{
  if(!snapshot)throw Error('Каталог не загружен');
  const f=Object.fromEntries(new FormData(edit));const draft={...f,mode,id:chosen?.id||f.id,place:f,confirmed:edit.elements.confirmed.checked};
  const sourceId='editor-'+crypto.randomUUID();
  const patch=buildPatch({...snapshot,draft,sourceId});
  saveJson('release-'+draft.id+'.json',patch);setStatus('edit-status','Пакет скачан. Он ещё не опубликован. Для выпуска требуется проверка и действующий процесс GitHub.');
 }catch(err){setStatus('edit-status',err.message,true)}
};
function db(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const req=indexedDB.open('prikhoperye-editor-preview',1);req.onupgradeneeded=()=>req.result.createObjectStore('intake',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Закройте другую вкладку редактора'))});
 return dbPromise;
}
async function transact(mode,operation){
 const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction('intake',mode);const req=operation(tx.objectStore('intake'));tx.oncomplete=()=>resolve(req?.result);tx.onabort=()=>reject(tx.error||Error('Не удалось сохранить данные'));tx.onerror=()=>reject(tx.error||Error('Ошибка хранилища'))})
}
async function refreshInbox(){records=await transact('readonly',store=>store.getAll());records.sort((a,b)=>b.created.localeCompare(a.created));$('count').textContent='('+records.length+')';renderInbox()}
function renderInbox(){
 const target=$('inbox');target.replaceChildren();if(!records.length){target.textContent='Пока нет материалов.';return}
 for(const r of records){
  const item=document.createElement('article');item.className='item';
  const h=document.createElement('h2');h.textContent=snapshot?.places.find(p=>p.id===r.placeId)?.name||r.placeId||'Место не определено';item.append(h);
  for(const s of [new Date(r.created).toLocaleString('ru-RU'),r.note,'Автор: '+(r.author||'не указан'),'Разрешение: '+({unknown:'уточнить',confirmed:'получено, проверить',denied:'нет'}[r.permission]||'уточнить')]){const p=document.createElement('p');p.textContent=s;item.append(p)}
  const actions=document.createElement('div');actions.className='actions';
  for(const f of r.photos){const b=document.createElement('button');b.type='button';b.textContent='Скачать '+f.name;b.onclick=()=>download(f.name,f.blob);actions.append(b)}
  const remove=document.createElement('button');remove.type='button';remove.textContent='Удалить';remove.onclick=async()=>{if(!confirm('Удалить материалы с этого устройства?'))return;try{await transact('readwrite',s=>s.delete(r.id));await refreshInbox()}catch(e){setStatus('intake-status',e.message,true)}};actions.append(remove);item.append(actions);target.append(item)
 }
}
async function validPhoto(blob){
 if(!types.includes(blob.type)||!blob.size||blob.size>MAX_FILE)return false;
 const a=new Uint8Array(await blob.slice(0,12).arrayBuffer());return blob.type==='image/jpeg'?a[0]===255&&a[1]===216&&a[2]===255:blob.type==='image/png'?a.slice(0,8).join(',')==='137,80,78,71,13,10,26,10':String.fromCharCode(...a.slice(0,4))==='RIFF'&&String.fromCharCode(...a.slice(8,12))==='WEBP'
}
intake.onsubmit=async e=>{
 e.preventDefault();const btn=intake.querySelector('button[type=submit]');btn.disabled=true;
 try{
  const f=Object.fromEntries(new FormData(intake)),files=[...intake.elements.photos.files];
  if(!f.note.trim()&&!files.length)throw Error('Добавьте описание или фотографию');
  if(files.reduce((s,x)=>s+x.size,0)>MAX_BATCH)throw Error('Не более 60 МБ за один приём');
  for(const file of files)if(!await validPhoto(file))throw Error('Неподдерживаемый или слишком большой файл: '+file.name);
  const rec={id:crypto.randomUUID(),created:new Date().toISOString(),placeId:f.placeId,note:f.note.trim(),author:f.author.trim(),permission:f.permission,photos:files.map(x=>({name:x.name,blob:x}))};
  await transact('readwrite',s=>s.add(rec));intake.reset();await refreshInbox();setStatus('intake-status','Материалы сохранены на этом устройстве. Не забудьте резервную копию.');
 }catch(err){setStatus('intake-status',err.message,true)}finally{btn.disabled=false}
};
function asDataUrl(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob)})}
$('backup').onclick=async()=>{try{
 const data=await transact('readonly',s=>s.getAll());const size=data.reduce((sum,r)=>sum+r.photos.reduce((n,f)=>n+f.blob.size,0),0);
 if(size>MAX_BATCH)throw Error('Копия слишком большая для этого прототипа; скачайте оригиналы отдельно.');
 const items=await Promise.all(data.map(async r=>({...r,photos:await Promise.all(r.photos.map(async f=>({name:f.name,data:await asDataUrl(f.blob)})))})));
 saveJson('PRIVATE-prikhoperye-intake-'+localDate()+'.json',{version:1,items});setStatus('intake-status','Закрытая копия скачана. Не загружайте её в публичный GitHub.');
}catch(e){setStatus('intake-status',e.message,true)}};
$('restore').onchange=async e=>{try{
 const f=e.target.files[0];if(!f)return;if(f.size>90*1024*1024)throw Error('Файл копии слишком большой');
 const b=JSON.parse(await f.text());if(b.version!==1||!Array.isArray(b.items))throw Error('Неверный формат копии');const restored=[];const seen=new Set();let total=0;
 for(const r of b.items){
  if(!r||typeof r.id!=='string'||seen.has(r.id)||!['created','placeId','note','author'].every(k=>typeof r[k]==='string')||!Number.isFinite(Date.parse(r.created))||!['unknown','confirmed','denied'].includes(r.permission)||!Array.isArray(r.photos))throw Error('Некорректная запись в копии');
  seen.add(r.id);const photos=[];
  for(const p of r.photos){if(typeof p.name!=='string'||typeof p.data!=='string'||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.data))throw Error('Некорректный файл в копии');
   const [head,encoded]=p.data.split(',');const raw=atob(encoded);const blob=new Blob([Uint8Array.from(raw,x=>x.charCodeAt(0))],{type:head.slice(5,-7)});total+=blob.size;
   if(total>MAX_BATCH||!await validPhoto(blob))throw Error('Некорректный или слишком большой снимок в копии');photos.push({name:p.name,blob})
  }
  restored.push({id:r.id,created:r.created,placeId:r.placeId,note:r.note,author:r.author,permission:r.permission,photos});
 }
 const existing=new Set((await transact('readonly',s=>s.getAllKeys())));
 await transact('readwrite',s=>{for(const r of restored)if(!existing.has(r.id))s.add(r)});await refreshInbox();setStatus('intake-status','Копия восстановлена; существующие записи не заменены.');
}catch(err){setStatus('intake-status',err.message,true)}finally{e.target.value=''}};
refreshPlaceSelect();refreshInbox().catch(e=>setStatus('intake-status','Хранилище недоступно: '+e.message,true));load();
