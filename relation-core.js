// Single relation vocabulary for editor, graph and static cards.
export const relationLabels = Object.freeze({
  contains: ['На территории','Где находится'],
  located_in: ['Где находится','На территории'],
  related_activity: ['Связанная активность','Связанная активность'],
  historical_connection: ['Связано с историей места','Связано с историей места'],
  nearby: ['Рядом','Рядом'],
  museum_unit_of: ['Основной музей','Музейная площадка'],
  relocated_to: ['Действующая площадка музея','Прежняя площадка музея'],
  same_museum: ['Другая площадка этого музея','Другая площадка этого музея']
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
  const places=new Map(catalog.places.map(p=>[p.id,p])),ids=new Set(places.keys()),seen=new Set(),pairs=new Set(),children=new Map(),museumParents=new Map(),relocations=new Map();
  const cultural=id=>['museums','culture'].includes(places.get(id)?.category);
  for(const edge of visits.relations??[]){
    if(!edge||Object.keys(edge).sort().join(',')!=='from,source,to,type')fail('invalid relation fields');
    const {from,to,type,source}=edge;
    if(!ids.has(from)||!ids.has(to)||from===to||!Object.hasOwn(relationLabels,type)||!Object.hasOwn(visits.sources,source))fail('invalid endpoints, type or source: '+JSON.stringify(edge));
    const k=relationKey(edge);
    // The static generator also rejects opposite directions with the same type.
    const pair=key(type,...[from,to].sort());
    if(seen.has(k)||pairs.has(pair))fail('duplicate or inverse relation: '+k);
    seen.add(k);pairs.add(pair);
    // Institutional membership is distinct from physical containment.
    if(type==='museum_unit_of'||type==='same_museum'){
      if(!cultural(from)||!cultural(to))fail('museum relation needs cultural places: '+from+' '+to);
      if(type==='museum_unit_of'){
        if(museumParents.has(from))fail('multiple main museums: '+from);
        museumParents.set(from,to);
      }
    }
    if(type==='relocated_to'){
      if(!cultural(from)||!cultural(to)||places.get(from).nav!==false)fail('museum relocation requires cultural places and a non-navigable former site: '+from+' '+to);
      if(relocations.has(from))fail('multiple relocation destinations: '+from);
      relocations.set(from,to);
    }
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
  // Check organizational hierarchy separately; do not infer physical proximity.
  for(const id of museumParents.keys()){
    const chain=new Set([id]);let parent=museumParents.get(id);
    while(parent!==undefined){
      if(chain.has(parent))fail('museum hierarchy cycle: '+parent);
      chain.add(parent);parent=museumParents.get(parent);
    }
  }
  for(const id of relocations.keys()){
    const chain=new Set([id]);let next=relocations.get(id);
    while(next!==undefined){
      if(chain.has(next))fail('relocation cycle: '+next);
      chain.add(next);next=relocations.get(next);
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
