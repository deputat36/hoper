import catalog from '../../data/catalog.js';
import registry from '../../data/entity-registry.js';
import {refreshTasks,newPlaceDraft,editorialCoverage} from '../../editor-workspace.js';
import {normalize} from '../../search.js';
import {researchBatches,researchPrompt} from '../../research-batches.js';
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
  const coverage=editorialCoverage(catalog,visits,{asOf:$('as-of').value});
  set('coverage-total',coverage.totalPlaces);
  set('coverage-facts',coverage.placesWithFacts+' / '+coverage.totalPlaces);
  set('coverage-features',coverage.placesWithFeatures+' / '+coverage.totalPlaces);
  set('coverage-questions',coverage.missingQuestionCount);
  set('coverage-sources',coverage.uniqueSources);
  set('coverage-navigation',coverage.navigablePlaces);
  $('coverage-categories').replaceChildren(...coverage.byCategory.map(item=>{
    const row=el('div');row.className='coverage-row';
    const heading=el('div');heading.className='coverage-heading';
    heading.append(el('strong',item.label),el('small',item.withFacts+' из '+item.total+' мест с фактами · '+item.withFeatures+' с характеристиками · '+item.navigable+' с навигацией'));
    const track=el('div');track.className='coverage-track';
    const fill=el('span');fill.style.width=item.factsCoverage+'%';track.append(fill);
    const percent=el('strong',item.factsCoverage+'%');percent.className='coverage-percent';
    row.append(heading,track,percent);return row;
  }));
  let questionSelection=coverage.questions,batches=[];
  function renderBatch(){
    const batch=batches[Number($('batch-number').value)-1];
    $('batch-prompt').value=batch?researchPrompt(batch):'';
    set('batch-status',batch?'Партия '+batch.number+' из '+batches.length+' · '+batch.items.length+' мест · '+batch.question_count+' вопросов':'Нет заданий по текущей выборке.');
    $('download-prompt').disabled=!batch;
    $('download-assignment').disabled=!batch;
  }
  function rebuildBatches(){
    batches=researchBatches(questionSelection,catalog,visits,{size:Number($('batch-size').value),focusOnly:$('batch-focus').checked});
    $('batch-number').replaceChildren(...batches.map(b=>new Option('Партия '+b.number+' · '+b.items.length+' мест',String(b.number))));
    renderBatch();
  }
  $('batch-size').addEventListener('change',rebuildBatches);
  $('batch-focus').addEventListener('change',rebuildBatches);
  $('batch-number').addEventListener('change',renderBatch);
  $('download-assignment').addEventListener('click',()=>{const b=batches[Number($('batch-number').value)-1];if(b)download(b.package_id+'-assignment.json',b)});
  $('download-prompt').addEventListener('click',()=>{const b=batches[Number($('batch-number').value)-1];if(!b)return;const url=URL.createObjectURL(new Blob([researchPrompt(b)],{type:'text/plain;charset=utf-8'}));const a=el('a');a.href=url;a.download=b.package_id+'-prompt.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
  function renderQuestions(){
    const category=$('question-category').value,q=normalize($('question-query').value);
    questionSelection=coverage.questions.filter(item=>(category==='all'||item.category===category)&&
      normalize([item.name,item.locality,item.label,item.question,item.profileLabel].join(' ')).includes(q));
    set('question-count','Найдено: '+questionSelection.length+' · контрольных вопросов: '+questionSelection.filter(x=>x.focus).length);
    $('coverage-questions-list').replaceChildren(...questionSelection.slice(0,100).map(item=>{
      const box=el('div');box.className='queue-item';
      box.append(el('h4',item.name+' · '+item.label),el('p',item.question),el('small',item.locality+' · '+item.profileLabel+' · '+(item.focus?'Контрольный вопрос':'Дополнительное поле')+' · Источник для проверки: '+item.sourceLabel));
      const link=el('a','Открыть карточку');link.href='/mesta/'+encodeURIComponent(item.place_id)+'/';link.target='_blank';link.rel='noopener';box.append(link);return box;
    }));
    if(questionSelection.length>100)$('coverage-questions-list').append(el('p','Показаны первые 100 записей. Экспорт содержит всю выборку.'));
    $('download-questions').disabled=questionSelection.length===0;
    rebuildBatches();
  }
  $('question-category').addEventListener('change',renderQuestions);
  $('question-query').addEventListener('input',renderQuestions);
  $('download-questions').addEventListener('click',()=>download('internal-editorial-questions.json',{kind:'internal_editorial_questions',schemaVersion:1,publication_allowed:false,items:questionSelection}));
  $('download-coverage').addEventListener('click',()=>download('internal-editorial-coverage.json',coverage));
  renderQuestions();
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
