// Single relation vocabulary for editor, graph and static cards.
export const relationLabels = Object.freeze({
  contains: ['На территории','Где находится'],
  located_in: ['Где находится','На территории'],
  related_activity: ['Связанная активность','Связанная активность'],
  historical_connection: ['Связано с историей места','Связано с историей места'],
  nearby: ['Рядом','Рядом']
});
const symmetric = new Set(['related_activity','historical_connection','nearby']);
const fail = message => {throw Error('Relation: '+message)};
const key = (...parts) => JSON.stringify(parts);
export function relationKey(edge){
  const {from,to,type}=edge;
  if(type==='contains')return key('contains',from,to);
  if(type==='located_in')return key('contains',to,from);
  return key(type,...[from,to].sort());
}
export function validateRelations(catalog,visits){
  const ids=new Set(catalog.places.map(p=>p.id)),seen=new Set(),pairs=new Set(),children=new Map();
  for(const edge of visits.relations??[]){
    if(!edge||Object.keys(edge).sort().join(',')!=='from,source,to,type')fail('invalid relation fields');
    const {from,to,type,source}=edge;
    if(!ids.has(from)||!ids.has(to)||from===to||!Object.hasOwn(relationLabels,type)||!Object.hasOwn(visits.sources,source))fail('invalid endpoints, type or source: '+JSON.stringify(edge));
    const k=relationKey(edge);
    // The static generator also rejects opposite directions with the same type.
    const pair=key(type,...[from,to].sort());
    if(seen.has(k)||pairs.has(pair))fail('duplicate or inverse relation: '+k);
    seen.add(k);pairs.add(pair);
    if(type==='contains'||type==='located_in'){
      const [parent,child]=type==='contains'?[from,to]:[to,from];
      if(!children.has(parent))children.set(parent,[]);
      children.get(parent).push(child);
    }
  }
  // Iterative DFS: containment must not form a cycle, even across the two labels.
  const done=new Set(),active=new Set();
  for(const id of children.keys()){
    if(done.has(id))continue;
    const stack=[[id,0]];active.add(id);
    while(stack.length){
      const frame=stack[stack.length-1],links=children.get(frame[0])??[];
      if(frame[1]===links.length){active.delete(frame[0]);done.add(frame[0]);stack.pop();continue;}
      const child=links[frame[1]++];
      if(active.has(child))fail('containment cycle: '+child);
      if(!done.has(child)){active.add(child);stack.push([child,0]);}
    }
  }
  return seen.size;
}
export function relationNeighbors(catalog,relations,id){
  const places=new Map(catalog.places.map(p=>[p.id,p]));
  return relations.filter(e=>e.from===id||e.to===id).map(e=>{
    const forward=e.from===id;
    return {place:places.get(forward?e.to:e.from),label:relationLabels[e.type][forward?0:1],edge:e};
  });
}
