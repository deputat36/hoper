import catalog from '../../data/catalog.js';
import {editorRows,editableFields,prepareFactChange,buildFactPatch,factDependencies} from '../../editor-core.js';
import {restoreFactDraft} from '../../editor-workspace.js';
const $=id=>document.getElementById(id);
const set=(id,text)=>{$(id).textContent=text};
const message=(id,text,error=false)=>{set(id,text);$(id).classList.toggle('error',error)};
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
const addOption=(select,value,label)=>select.add(new Option(label,value));
if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
  message('notice','Инструмент доступен только в локальной рабочей копии. Публичного доступа к редактированию нет.',true);
}else{
  try{
    const response=await fetch('../../data/place-visits.json',{cache:'no-store'});
    if(!response.ok)throw Error('Не удалось загрузить редакционные факты');
    const visits=await response.json(), rows=editorRows(catalog,visits), queue=new Map();
    let current=null;
    const norm=s=>String(s).toLocaleLowerCase('ru').replaceAll('ё','е');
    const sourceSelect=$('source');
    for(const [id,s] of Object.entries(visits.sources).sort((a,b)=>a[1].label.localeCompare(b[1].label,'ru')))addOption(sourceSelect,id,s.label+' · '+s.checked);
    addOption(sourceSelect,'__new__','Добавить новый источник…');
    set('total',rows.length);set('gaps',rows.filter(r=>r.missing.length).length);
    function renderList(){
      const q=norm($('query').value.trim()),scope=$('scope').value;
      const list=rows.filter(r=>norm([r.place.name,r.place.locality,r.place.area,r.place.id].join(' ')).includes(q)&&
        (scope==='all'||scope==='missing'&&r.missing.length||scope==='queued'&&[...queue.values()].some(c=>c.id===r.place.id)));
      set('result-count','Найдено: '+list.length);
      $('results').replaceChildren(...list.map(r=>{
        const b=el('button',r.place.name);b.type='button';b.className='result';b.setAttribute('aria-pressed',String(current?.place.id===r.place.id));
        b.append(el('small',r.place.locality+' · '+r.profile+' · фактов: '+r.factCount+' · вопросов: '+r.missing.length));
        b.addEventListener('click',()=>selectPlace(r));return b;
      }));
    }
    function renderSource(){
      const sid=sourceSelect.value,s=visits.sources[sid];$('new-source').hidden=sid!=='__new__';
      set('source-info',s?s.url+' · сверено '+s.checked:'');
      $('reviewed').checked=false;
    }
    function fieldChanged(){
      const field = $('field').value;
      const old=visits.places[current.place.id]?.facts?.[field];
      const affected = factDependencies(current.place.id, field);
      const dependencies = $('fact-dependencies');
      dependencies.hidden = !affected.length;
      dependencies.textContent = affected.length ?
        'На этот факт опираются характеристики «' + affected.join('», «') + '». Сверяйте их вместе с фактом.' : '';
      set('old-fact',old?old.text+'\nИсточник: '+old.source:'Сведения отсутствуют');
      $('new-fact').value=old?.text??'';sourceSelect.value=old?.source??'';renderSource();
      set('form-status','');
    }
    function selectPlace(r){
      current=r;set('place-name',r.place.name);set('place-meta',r.profile+' · '+r.place.locality+' · '+r.place.id);
      $('place-preview').replaceChildren(el('p',r.place.intro),el('p','Посещение: '+r.place.visit));
      $('missing').replaceChildren(...(r.missing.length?r.missing.map(x=>el('li',x.question)):[el('li','Обязательные вопросы профиля заполнены; это не гарантия актуальности.')]));
      $('field').replaceChildren(...editableFields(r.place).map(f=>new Option(f.label,f.key)));
      if(r.missing[0]&&editableFields(r.place).some(f=>f.key===r.missing[0].key))$('field').value=r.missing[0].key;
      $('fact-form').hidden=false;fieldChanged();renderList();
    }
    function renderQueue(){
      set('queued',queue.size);$('export').disabled=!queue.size;
      $('queue').replaceChildren(...[...queue.entries()].map(([key,c])=>{
        const box=el('div');box.className='queue-item';box.append(el('h3',rows.find(r=>r.place.id===c.id).place.name+' · '+c.field),el('p','Было: '+(c.previous?.text??'—')),el('p','Станет: '+c.next.text),el('small',c.source.url+' · '+c.source.checked));
        const remove=el('button','Удалить из очереди');remove.type='button';remove.addEventListener('click',()=>{queue.delete(key);renderQueue();renderList()});box.append(el('p'),remove);return box;
      }));
    }
    $('query').addEventListener('input',renderList);$('scope').addEventListener('change',renderList);
    $('field').addEventListener('change',fieldChanged);sourceSelect.addEventListener('change',renderSource);
    $('fact-form').addEventListener('submit',event=>{
      event.preventDefault();try{
        const fresh=sourceSelect.value==='__new__';
        const c=prepareFactChange({catalog,visits,id:current.place.id,field:$('field').value,text:$('new-fact').value,
          sourceId:fresh?$('source-id').value.trim():sourceSelect.value,
          source:fresh?{label:$('source-label').value,url:$('source-url').value,checked:$('source-date').value}:undefined,
          reviewed:$('reviewed').checked});
        queue.set(c.id+'/'+c.field,c);renderQueue();renderList();message('form-status','Изменение в очереди. Сайт не изменён.');$('reviewed').checked=false;
      }catch(e){message('form-status',e.message,true)}
    });
    $('save-draft').addEventListener('click',()=>{
      const report={kind:'internal_fact_draft',schemaVersion:1,publication_allowed:false,changes:[...queue.values()]};
      const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}));
      const a=el('a');a.href=url;a.download='internal-fact-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      message('draft-status','Черновик сохранён в файл. Не публиковать.');
    });
    $('restore-draft').addEventListener('change',async()=>{
      const file=$('restore-draft').files[0];if(!file)return;
      try{
        if(file.size>16000000)throw Error('Файл превышает 16 МБ.');
        const result=restoreFactDraft(JSON.parse(await file.text()),catalog,visits);
        if(result.blocked.length){
          message('draft-status','Восстановление заблокировано: '+result.blocked.map(b=>(b.entry?.id??'?')+'/'+(b.entry?.field??'?')+' — '+b.reason).join('; '),true);
          return;
        }
        if(!confirm('Сравните сведения и источники перед восстановлением. Подтверждаете повторную проверку '+result.changes.length+' записей? Текущая очередь будет заменена.'))return;
        queue.clear();for(const c of result.changes)queue.set(c.id+'/'+c.field,c);
        $('base').value='';renderQueue();renderList();message('draft-status','Очередь восстановлена. Укажите актуальный SHA перед экспортом.');
      }catch(e){message('draft-status',e.message,true)}finally{$('restore-draft').value=''}
    });
    $('export').addEventListener('click',()=>{
      try{
        const patch=buildFactPatch($('base').value.trim(),[...queue.values()],visits);
        const url=URL.createObjectURL(new Blob([JSON.stringify(patch,null,2)+'\n'],{type:'application/json'}));
        const a=el('a');a.href=url;a.download='public-delta.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        message('export-status','Патч сформирован. Проверьте его штатным скриптом выпуска.');
      }catch(e){message('export-status',e.message,true)}
    });
    renderList();renderQueue();$('editor').hidden=false;set('notice','Локальная рабочая копия. Изменения не отправляются на сервер.');
  }catch(e){message('notice',e.message,true)}
}
