import catalog from '../../data/catalog.js';
import {parseResearch,reviewResearch,compareResearchFact,researchTasks} from '../../research-import.js';
import {normalize} from '../../search.js';
import {restoreResearchReview} from '../../editor-workspace.js';
const $=id=>document.getElementById(id);
const set=(id,text)=>{$(id).textContent=text};
const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text??'';return n};
const download=(name,data)=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
  const a=node('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
const showValue=v=>typeof v==='string'?v:JSON.stringify(v??null);
if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))set('notice','Инструмент доступен только в локальной рабочей копии.');
else try{
  const response=await fetch('../../data/place-visits.json',{cache:'no-store'});if(!response.ok)throw Error('Не удалось загрузить факты.');
  const visits=await response.json();
  let parsed=null, model=null,current=null,decisions=new Map(),originalText='';
  const statuses={missing:'Новое поле',same:'Совпадает по тексту',different:'Отличается — проверить',mapping_required:'Требуется сопоставление поля'};
  function renderList(){
    if(!model)return;
    const q=normalize($('search').value),scope=$('scope').value;
    $('rows').replaceChildren(...model.rows.filter(r=>(scope==='all'||scope===r.state)&&normalize([r.name,r.location,r.id].join(' ')).includes(q)).map(r=>{
      const b=node('button',r.name);b.type='button';b.className='result';b.setAttribute('aria-pressed',String(current?.id===r.id));
      b.append(node('small',r.location+' · '+(r.candidates.length?'Возможных совпадений: '+r.candidates.length:'Новый кандидат')+(decisions.has(r.id)?' · есть отметка':'')));
      b.addEventListener('click',()=>selectRow(r));return b;
    }));
  }
  function renderFacts(){
    const place=catalog.places.find(p=>p.id===$('target').value);
    $('facts').replaceChildren(...(current.facts.length?current.facts.map(f=>{
      const box=node('div');box.className='queue-item';const c=compareResearchFact(f,place,visits);
      box.append(node('h4',String(f.field??'Поле не указано')+' · '+statuses[c.state]),node('p','Предложено: '+showValue(f.value)),node('p','В каталоге: '+(c.old?.text??'—')),node('small','Внешняя отметка: '+String(f.verification_status??'нет')+' · Источники: '+(Array.isArray(f.source_ids)?f.source_ids.join(', '):'—')));return box;
    }):[node('p','Отдельные факты не указаны. Проверьте описание объекта.')]));
  }
  function selectRow(r){
    current=r;set('title',r.name);set('location',r.location+' · '+r.id);set('description',r.description);
    const select=$('target');select.replaceChildren(new Option('Не принято решение',''),new Option('Новый кандидат — не публиковать','__new__'));
    for(const c of r.candidates)select.add(new Option(c.name+' · '+c.locality+' · '+c.reason,c.id));
    const others=catalog.places.filter(p=>!r.candidates.some(c=>c.id===p.id));
    const group=document.createElement('optgroup');group.label='Другие места каталога';for(const p of others)group.append(new Option(p.name+' · '+p.locality+' · '+p.area,p.id));select.append(group);
    select.value=decisions.get(r.id)??'';set('match-status','');
    $('sources').replaceChildren(...(r.sourceRefs.length?r.sourceRefs.map(s=>{const box=node('div');box.className='queue-item';box.append(node('h4',s.id+(s.found?'':' · отсутствует')),node('p',s.found?showValue(s.source):'Источник не найден в пакете.'));return box;}):[node('p','Ссылки на источники не указаны.')]));
    $('review').hidden=false;renderFacts();renderList();
  }
  $('file').addEventListener('change',async()=>{
    const file=$('file').files[0];if(!file)return;
    if(decisions.size&&!confirm('Загрузить другой пакет? Несохранённые отметки текущего пакета будут потеряны.')){$('file').value='';return;}
    try{
      if(file.size>16000000)throw Error('Файл превышает 16 МБ.');
      const input=await file.text();let report=null;
      try{report=JSON.parse(input)}catch{}
      if(report?.kind==='internal_research_review'){
        const restored=restoreResearchReview(report,catalog,visits);
        if(restored.blocked.length)throw Error('Отчёт содержит '+restored.blocked.length+' недействительных отметок. Исправьте их в копии файла; прежняя очередь сохранена.');
        ({parsed,model,decisions,originalText}=restored);
      }else{
        const next=parseResearch(input),nextModel=reviewResearch(next,catalog,visits);
        parsed=next;model=nextModel;originalText=input;decisions=new Map();
      }
      current=null;
      set('places-count',model.rows.length);set('match-count',model.rows.filter(r=>r.candidates.length).length);set('new-count',model.rows.filter(r=>!r.candidates.length).length);
      set('package-meta',model.packageId+' · фактов вне массива places: '+model.unmatchedFacts+' (сохранены в исходнике) · другие разделы: '+model.retainedSections.join(', '));
      set('title','Выберите запись');set('description','');set('location','');$('review').hidden=true;$('package').hidden=false;renderList();set('import-status','Пакет загружен локально. Отметок восстановлено: '+decisions.size+'. Публикация не выполнялась.');
    }catch(e){set('import-status',e.message)}
  });
  $('search').addEventListener('input',renderList);$('scope').addEventListener('change',renderList);$('target').addEventListener('change',renderFacts);
  $('save-match').addEventListener('click',()=>{const value=$('target').value;if(value)decisions.set(current.id,value);else decisions.delete(current.id);set('match-status','Отметка сохранена в памяти вкладки.');renderList()});
  $('tasks').addEventListener('click',()=>download('research-tasks.json',researchTasks(catalog,visits)));
  $('export-review').addEventListener('click',()=>{download('internal-research-review.json',{kind:'internal_research_review',publication_allowed:false,package_id:model.packageId,original_text:originalText,decisions:[...decisions].map(([id,target])=>({id,target,status:'pending_review'})),review:model});set('export-status','Внутренний отчёт сохранён. Не публиковать.');});
  $('research').hidden=false;set('notice','Локальный режим. Данные не отправляются на сервер.');
}catch(e){set('notice',e.message)}
