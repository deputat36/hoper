import catalog from '../../data/catalog.js';
import registry from '../../data/entity-registry.js';
import {refreshTasks,newPlaceDraft} from '../../editor-workspace.js';
import {normalize} from '../../search.js';
const $=id=>document.getElementById(id);
const set=(id,value)=>{$(id).textContent=value};
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text??'';return n};
const download=(name,data)=>{const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
const stateLabels={unknown_date:'Дата требует проверки',overdue:'Срок истёк',scheduled:'Запланировано',historical:'Историческое сведение',stale:'Требует перепроверки'};
if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))set('notice','Доступно только в локальной рабочей копии.');
else try{
  const response=await fetch('../../data/place-visits.json',{cache:'no-store'});if(!response.ok)throw Error('Не удалось загрузить факты.');
  const visits=await response.json();
  let selection=null,draft=null;
  $('as-of').value=new Date().toISOString().slice(0,10);
  function render(){
    try{
      const all=refreshTasks(catalog,visits,{asOf:$('as-of').value}),due=all.items.filter(x=>x.state!=='scheduled');
      set('fact-count',all.items.filter(x=>x.kind==='fact').length);set('due-count',due.length);set('safety-count',due.filter(x=>x.priority==='safety').length);
      const scope=$('scope').value,q=normalize($('query').value);
      const items=all.items.filter(x=>(scope==='all'||x.state!=='scheduled'&&(scope!=='safety'||x.priority==='safety'))&&normalize([x.name,x.locality,x.label,x.field].join(' ')).includes(q));
      selection={...all,items};set('count','Найдено: '+items.length);
      $('tasks').replaceChildren(...items.slice(0,200).map(t=>{
        const box=el('div');box.className='queue-item';box.append(el('h4',t.name+' · '+t.label),el('p',t.text),el('small',stateLabels[t.state]+' · '+(t.kind==='feature'?'Характеристика':'Факт')+' · '+(t.checked??'дата неизвестна')+(t.due?' · следующая проверка '+t.due:'')));
        const link=el('a','Открыть карточку');link.href='/mesta/'+encodeURIComponent(t.place_id)+'/';link.target='_blank';link.rel='noopener';box.append(el('p'),link);return box;
      }));if(items.length>200)$('tasks').append(el('p','Показано 200 записей. Экспорт включает всю выборку.'));
      $('download-tasks').disabled=false;
    }catch(e){selection=null;set('count',e.message);$('tasks').replaceChildren();$('download-tasks').disabled=true}
  }
  for(const id of ['as-of','scope','query'])$(id).addEventListener(id==='query'?'input':'change',render);
  $('download-tasks').addEventListener('click',()=>{if(selection)download('internal-refresh-tasks.json',selection)});
  for(const l of registry.localities){const a=registry.areas.find(a=>a.id===l.areaId),r=registry.regions.find(r=>r.id===a.regionId);$('locality').add(new Option(l.name+' · '+a.name+' · '+r.name,l.id))}
  const read=()=>({id:$('place-id').value,name:$('name').value,category:$('category').value,localityId:$('locality').value,address:$('address').value,intro:$('intro').value,see:$('see').value,visit:$('visit').value,sourceUrl:$('source-url').value,notes:$('notes').value});
  function prepare(){
    draft=newPlaceDraft(read(),catalog);const p=draft.place;
    $('draft-view').replaceChildren(el('h3',p.name),el('p',p.locality+' · '+p.area),el('p',p.intro),el('p',p.see),el('p','Перед поездкой: '+p.visit));
    $('matches').replaceChildren(...(draft.candidates.length?draft.candidates.map(c=>el('li',c.name+' · '+c.locality+' · '+c.reason)):[el('li','Совпадений не предложено. Это не доказательство уникальности.')]));
    $('warnings').replaceChildren(...draft.warnings.map(w=>el('li',w)));
    $('preview').hidden=false;set('draft-status','Черновик подготовлен. Публикация заблокирована.');
  }
  $('new-place').addEventListener('input',()=>{draft=null;$('preview').hidden=true;set('draft-status','')});
  $('new-place').addEventListener('submit',e=>{e.preventDefault();try{prepare()}catch(e){draft=null;$('preview').hidden=true;set('draft-status',e.message)}});
  $('download-draft').addEventListener('click',()=>{if(draft)download('internal-place-draft.json',draft)});
  $('restore-place').addEventListener('change',async()=>{
    const file=$('restore-place').files[0];if(!file)return;
    try{
      if(file.size>1000000)throw Error('Файл превышает 1 МБ.');
      const report=JSON.parse(await file.text());if(report.kind!=='internal_place_draft'||report.schemaVersion!==1||report.publication_allowed!==false)throw Error('Некорректный черновик.');
      const value=newPlaceDraft({...report.place,localityId:report.localityId,sourceUrl:report.sourceUrl,notes:report.notes},catalog);
      if(!confirm('Заменить текущие поля сохранённым черновиком?'))return;
      const p=value.place;for(const [id,v] of Object.entries({'place-id':p.id,name:p.name,category:p.category,locality:value.localityId,address:p.address,intro:p.intro,see:p.see,visit:p.visit,'source-url':value.sourceUrl,notes:value.notes}))$(id).value=v;
      prepare();
    }catch(e){set('draft-status',e.message)}finally{$('restore-place').value=''}
  });
  render();$('workspace').hidden=false;set('notice','Локальный режим. Исследования не отправляются на сервер.');
}catch(e){set('notice',e.message)}
