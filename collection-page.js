import catalog from './data/catalog.js';
import {buildCollections,collectionDefinitions} from './collections.js?v=insights-v1';
import {featureKeys,featureState} from './features.js?v=insights-v1';
const section=document.querySelector('[data-collection]');
if(section){
 const id=section.dataset.collection,def=collectionDefinitions.find(c=>c.id===id);
 if(def){
  const collection=buildCollections(catalog.places).find(c=>c.id===id),list=document.getElementById('collection-results'),status=document.getElementById('collection-status');
  const ids=new Set(collection?.ids??[]),keys=featureKeys(def.feature,def.category);
  const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
  const items=catalog.places.filter(p=>ids.has(p.id)).map(p=>{
   const li=el('li');li.className='guide-list-item';li.dataset.placeId=p.id;
   const content=el('div'),h=el('h3'),a=el('a',p.name);a.href=p.path;h.append(a);content.append(h,el('p',p.locality+' · '+p.region));
   for(const key of keys){const state=featureState(p.id,key);if(state.state!=='reported')continue;const evidence=state.evidence;content.append(el('p',evidence.text));const small=el('small','Источник сверен '+evidence.checked.split('-').reverse().join('.')+' · '),link=el('a','Источник в карточке');link.href=p.path+'#evidence-'+evidence.source;small.append(link);const line=el('p');line.append(small);content.append(line);}
   li.append(content);return li;
  });
  list.replaceChildren(...items);status.textContent=items.length?'По данным каталога на '+new Date().toISOString().slice(0,10).split('-').reverse().join('.')+': '+items.length+' мест. Сведения требуют уточнения перед визитом.':'Сейчас нет мест с непросроченным подтверждением этого условия. Это не означает, что услуга отсутствует; проверьте общий каталог.';
 }
}
