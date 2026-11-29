import {relationLabels,validateRelations,relationNeighbors} from './relation-core.js';
import {sourceMetadata} from './editor-core.js';
export {relationLabels,relationNeighbors};
const fail=m=>{throw Error(m)};
const same=(a,b)=>a?.label===b?.label&&a?.url===b?.url&&a?.checked===b?.checked;
const idOK=id=>typeof id==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
function mergeSources(visits,changes){
  const sources=Object.assign(Object.create(null),visits.sources),used=Object.create(null);
  for(const c of changes){
    const id=c.edge.source,metadata=c.metadata;
    if(Object.hasOwn(sources,id)&&!same(sources[id],metadata))fail('ID источника уже занят: '+id);
    sources[id]=metadata;used[id]=metadata;
  }
  return {sources,used};
}
export function prepareRelation({catalog,visits,queue=[],from,to,type,sourceId,source,reviewed,today}){
  if(reviewed!==true)fail('Подтвердите, что источник подтверждает именно эту связь.');
  if(!idOK(sourceId))fail('Некорректный ID источника.');
  const known=Object.hasOwn(visits.sources,sourceId)?visits.sources[sourceId]:null;
  const metadata=sourceMetadata(source??known,today);
  const change={edge:{from,to,type,source:sourceId},metadata};
  const combined=[...queue,change];
  const {sources}=mergeSources(visits,combined);
  validateRelations(catalog,{sources,relations:[...(visits.relations??[]),...combined.map(c=>c.edge)]});
  return change;
}
export function buildRelationPatch(base,changes,catalog,visits,today){
  if(typeof base!=='string'||!/^[a-f0-9]{40}$/.test(base))fail('Укажите полный SHA текущего Git HEAD.');
  if(!Array.isArray(changes)||!changes.length||changes.length>2000)fail('Нет допустимой очереди изменений.');
  const validated=[];
  for(const c of changes)validated.push(prepareRelation({catalog,visits,queue:validated,from:c.edge.from,to:c.edge.to,type:c.edge.type,sourceId:c.edge.source,source:c.metadata,reviewed:true,today}));
  const {used}=mergeSources(visits,validated);
  return {base,sources:used,create:[],update:[],relations:validated.map(c=>c.edge)};
}
