import catalog from '../../data/catalog.js';
import {relationLabels,prepareRelation,buildRelationPatch} from '../../relation-editor.js';
import {validateRelations} from '../../relation-core.js';
import {normalize} from '../../search.js';
const $=id=>document.getElementById(id);
const set=(id,t)=>{$(id).textContent=t};
const el=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n};
const options={contains:'Первое место включает второе',located_in:'Первое место находится во втором',related_activity:'Связанная активность',historical_connection:'Историческая связь',nearby:'Расположены рядом'};
if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))set('notice','Доступно только локально.');
else try{
 const res=await fetch('../../data/place-visits.json',{cache:'no-store'});if(!res.ok)throw Error('Не удалось загрузить сведения.');
 const visits=await res.json(),queue=[],relations=visits.relations??[],places=new Map(catalog.places.map(p=>[p.id,p]));
 validateRelations(catalog,visits);
 const title=id=>places.get(id)?.name??'Не выбрано';
 const sorted=[...catalog.places].sort((a,b)=>a.name.localeCompare(b.name,'ru'));
 for(const id of ['from','to']){const select=$(id);select.add(new Option('Выберите место',''));for(const p of sorted)select.add(new Option(p.name+' · '+p.locality+' · '+p.id,p.id));}
 for(const [key,label] of Object.entries(options))$('type').add(new Option(label,key));
 $('source').add(new Option('Выберите источник',''));
 for(const [id,s] of Object.entries(visits.sources).sort((a,b)=>a[1].label.localeCompare(b[1].label,'ru')))$('source').add(new Option(s.label+' · '+s.checked,id));
 $('source').add(new Option('Добавить новый источник…','__new__'));
 set('total',relations.length);set('places',new Set(relations.flatMap(e=>[e.from,e.to])).size);
 function preview(){
   const type=$('type').value,from=$('from').value,to=$('to').value;
   set('forward',title(from)+' → '+relationLabels[type][0]+': '+title(to));
   set('reverse',title(to)+' → '+relationLabels[type][1]+': '+title(from));
   $('reviewed').checked=false;
 }
 function sourceChange(){
   const id=$('source').value,s=Object.hasOwn(visits.sources,id)?visits.sources[id]:null;
   $('new-source').hidden=id!=='__new__';set('source-info',s?s.url+' · '+s.checked:'');$('reviewed').checked=false;
 }
 function renderExisting(){
   const q=normalize($('query').value);
   $('existing').replaceChildren(...relations.filter(e=>normalize([title(e.from),title(e.to),options[e.type]].join(' ')).includes(q)).map(e=>{
     const n=el('div');n.className='queue-item';n.append(el('h4',title(e.from)+' → '+title(e.to)),el('p',options[e.type]),el('small',visits.sources[e.source].label+' · '+visits.sources[e.source].checked));return n;
   }));
 }
 function renderQueue(){
   set('queued',queue.length);$('export').disabled=!queue.length;
   $('queue').replaceChildren(...queue.map((c,i)=>{
     const e=c.edge,n=el('div');n.className='queue-item';n.append(el('h4',title(e.from)+' → '+title(e.to)),el('p',options[e.type]),el('p',c.metadata.label+' · '+c.metadata.checked));
     const b=el('button','Удалить');b.type='button';b.addEventListener('click',()=>{queue.splice(i,1);renderQueue()});n.append(b);return n;
   }));
 }
 for(const id of ['from','to','type'])$(id).addEventListener('change',preview);
 $('source').addEventListener('change',sourceChange);$('new-source').addEventListener('input',()=>{$('reviewed').checked=false});
 $('query').addEventListener('input',renderExisting);
 $('relation-form').addEventListener('submit',e=>{
   e.preventDefault();try{
     const fresh=$('source').value==='__new__';
     const change=prepareRelation({catalog,visits,queue,from:$('from').value,to:$('to').value,type:$('type').value,sourceId:fresh?$('source-id').value.trim():$('source').value,source:fresh?{label:$('source-label').value,url:$('source-url').value,checked:$('source-date').value}:undefined,reviewed:$('reviewed').checked});
     queue.push(change);renderQueue();$('reviewed').checked=false;set('status','Связь добавлена в локальную очередь.');
   }catch(e){set('status',e.message)}
 });
 $('export').addEventListener('click',()=>{
   try{const patch=buildRelationPatch($('base').value.trim(),queue,catalog,visits);const url=URL.createObjectURL(new Blob([JSON.stringify(patch,null,2)+'\n'],{type:'application/json'}));const a=el('a');a.href=url;a.download='public-delta.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);set('export-status','Патч сформирован. Сайт не изменён.');}catch(e){set('export-status',e.message)}
 });
 renderExisting();renderQueue();preview();$('workspace').hidden=false;set('notice','Локальный режим. Данные не отправляются на сервер.');
}catch(e){set('notice',e.message)}
