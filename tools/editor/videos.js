import catalog from '../../data/catalog.js';
import data from '../../data/videos.js';
import {draftVideoCsv,searchVideoTargets,stageVideoCsv,stageOneVideo} from '../../video-editor.js';
import {validateVideoCatalog} from '../../vk-videos.js';
const $=id=>document.getElementById(id);
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text??'';return n};
const say=(id,text,error=false)=>{$(id).textContent=text;$(id).classList.toggle('error',error);};
const button=(text,action)=>{const b=el('button',text);b.type='button';b.addEventListener('click',action);return b;};
if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))say('notice','Доступно только в локальной рабочей копии.');
else try{
  validateVideoCatalog(data,catalog.places,catalog.routes);
  let queue=[];
  const selected={place:new Set(),route:new Set()};
  const byKind={place:new Map(catalog.places.map(p=>[p.id,p])),route:new Map(catalog.routes.map(p=>[p.id,p]))};
  const label=(kind,id)=>byKind[kind].get(id)?.name||id;
  const author=$('video-author');
  for(const [id,a] of Object.entries(data.contributors))author.add(new Option(a.name+(a.projectName?' · '+a.projectName:''),id));
  function renderSources(){
    const playlists=(data.playlists||[]).filter(p=>p.contributorId===author.value);
    $('video-playlists').replaceChildren(el('h3','Плейлисты ('+playlists.length+')'),...playlists.map((p,i)=>{
      const item=el('p'),a=el('a',p.title||'Подборка '+(i+1));a.href=p.url;a.target='_blank';a.rel='noopener noreferrer';
      item.append(a,el('small',' · '+({reviewed:'проверено','pending-review':'состав уточняется',unavailable:'недоступно'}[p.accessStatus]||'требует проверки')));return item;
    }));
    const records=data.videos.filter(v=>v.contributorId===author.value);
    $('video-existing').replaceChildren(...(records.length?records.map(v=>el('p',v.title+' · '+(v.published?'опубликовано':'черновик'))):[el('p','Записей пока нет.')]));
  }
  function renderSelected(){
    const items=[];
    for(const kind of ['place','route'])for(const id of selected[kind]){
      const row=el('div');row.className='queue-item';row.append(el('p',label(kind,id)),button('Убрать',()=>{selected[kind].delete(id);renderSelected();renderSearch();}));items.push(row);
    }
    $('video-selected').replaceChildren(...(items.length?items:[el('p','Объекты пока не выбраны.')]));
  }
  function renderSearch(){
    const kind=$('video-kind').value,query=$('video-query').value;
    const matches=searchVideoTargets(catalog,query,kind);
    say('video-match-count',query.trim()?(matches.length?matches.length+' результатов (до 60)':'Ничего не найдено.'):'Введите название или населённый пункт.');
    $('video-matches').replaceChildren(...matches.map(p=>{
      const b=button(p.name,()=>{if(selected[kind].has(p.id))selected[kind].delete(p.id);else selected[kind].add(p.id);renderSelected();renderSearch();});
      b.className='result';b.dataset.targetId=p.id;b.setAttribute('aria-pressed',String(selected[kind].has(p.id)));
      b.append(el('small',[p.locality,p.area,p.region].filter(Boolean).join(' · ')+' · '+p.id));return b;
    }));
  }
  function renderQueue(){
    say('video-queued',String(queue.length));
    $('video-export').disabled=!queue.length;
    $('video-queue').replaceChildren(...(queue.length?queue.map((v,i)=>{
      const row=el('div');row.className='queue-item';row.append(el('strong',v.title),el('p',data.contributors[v.contributorId].name+' · '+v.id),el('p',[...v.placeIds.map(id=>label('place',id)),...v.routeIds.map(id=>label('route',id))].join(' · ')||'Привязки уточняются'),button('Удалить из очереди',()=>{queue=queue.filter((_,j)=>i!==j);renderQueue();}));return row;
    }):[el('p','Очередь пуста.')]));
  }
  const summary=result=>'Добавлено: '+result.added.length+'. Уже есть, пропущено: '+result.skipped.length+'.';
  $('video-form').addEventListener('submit',event=>{
    event.preventDefault();
    try{
      const result=stageOneVideo({title:$('video-title').value,source:$('video-source').value,description:$('video-description').value,contributorId:author.value,placeIds:[...selected.place],routeIds:[...selected.route]},data,catalog,queue);
      queue=result.queue;renderQueue();say('video-form-status',summary(result));
      if(result.added.length){$('video-title').value='';$('video-source').value='';$('video-description').value='';selected.place.clear();selected.route.clear();renderSelected();renderSearch();}
    }catch(error){say('video-form-status',error.message,true);}
  });
  $('video-import').addEventListener('click',async()=>{
    const file=$('video-csv').files[0];
    if(!file){say('video-import-status','Выберите CSV.',true);return;}
    if(file.size>5000000){say('video-import-status','Файл слишком большой.',true);return;}
    $('video-import').disabled=true;
    try{const result=stageVideoCsv(await file.text(),data,catalog,queue);queue=result.queue;renderQueue();say('video-import-status',summary(result));}
    catch(error){say('video-import-status',error.message,true);}
    finally{$('video-import').disabled=false;}
  });
  $('video-export').addEventListener('click',()=>{
    const url=URL.createObjectURL(new Blob(['\uFEFF',draftVideoCsv(queue)],{type:'text/csv;charset=utf-8'}));
    const a=el('a');a.href=url;a.download='internal-video-drafts.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  window.addEventListener('beforeunload',event=>{if(queue.length){event.preventDefault();event.returnValue='';}});
  author.addEventListener('change',renderSources);
  $('video-kind').addEventListener('change',renderSearch);$('video-query').addEventListener('input',renderSearch);
  say('video-published',String(data.videos.filter(v=>v.published).length));say('video-drafts',String(data.videos.filter(v=>!v.published).length));
  renderSources();renderSelected();renderSearch();renderQueue();$('notice').hidden=true;$('video-workspace').hidden=false;
}catch(error){say('notice',error.message,true);}
