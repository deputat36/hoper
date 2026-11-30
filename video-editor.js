import {planVideoImport} from './video-import.js';
const cols=['id','title','source','place_ids','route_ids','description','contributor_id','order','published'];
const normalize=s=>String(s??'').toLocaleLowerCase('ru').replaceAll('ё','е').replace(/[^a-zа-я0-9]+/g,' ').trim();
const csvCell=value=>'"'+String(value??'').replaceAll('"','""')+'"';
export function draftVideoCsv(videos){
  return cols.join(',')+'\n'+videos.map(v=>[v.id,v.title,v.source,v.placeIds.join(';'),v.routeIds.join(';'),v.description,v.contributorId,v.order,'false'].map(csvCell).join(',')).join('\n')+'\n';
}
export function searchVideoTargets(catalog,query,kind='place'){
  const tokens=normalize(query).split(' ').filter(Boolean);
  if(!tokens.length)return [];
  const items=kind==='route'?catalog.routes:catalog.places;
  return items.filter(p=>{
    const hay=normalize([p.name,p.id,p.locality,p.area,p.region,...(p.aliases||[])].join(' '));
    return tokens.every(token=>hay.includes(token));
  }).sort((a,b)=>a.name.localeCompare(b.name,'ru')||a.id.localeCompare(b.id)).slice(0,60);
}
// Always preview against current catalogue and staged records. Never publish here.
export function stageVideoCsv(text,current,catalog,queue=[]){
  const merged={...current,videos:[...current.videos,...queue]};
  const result=planVideoImport(text,merged,catalog);
  return {queue:[...queue,...result.added],added:result.added,skipped:result.skipped};
}
export function stageOneVideo(input,current,catalog,queue=[]){
  const record={id:'',title:input.title,source:input.source,description:input.description,
    contributorId:input.contributorId,placeIds:input.placeIds,routeIds:input.routeIds,order:''};
  return stageVideoCsv(draftVideoCsv([record]),current,catalog,queue);
}
