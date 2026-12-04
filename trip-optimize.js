import { canNavigate } from './trip.js?v=storage-status-1';
import { distanceBetween } from './map-location.js?v=module-unify-1';
export const optimizationLimit=40;
const epsilon=0.000001;
export function proposeTripOrder(places,roundTrip=false) {
  if(places.length<(roundTrip?3:4)) return {issue:'few'};
  if(places.length>optimizationLimit) return {issue:'many'};
  if(places.some(p=>!canNavigate(p))) return {issue:'uncertain'};
  if(new Set(places.map(p=>p.id)).size!==places.length) return {issue:'duplicate'};
  const n=places.length;
  const distances=places.map(a=>places.map(b=>distanceBetween(a,b)));
  const length=order=>order.slice(1).reduce((sum,id,i)=>sum+distances[order[i]][id],0)+(roundTrip?distances[order.at(-1)][order[0]]:0);
  const original=places.map((_,i)=>i);
  const before=length(original);
  // Fixed endpoints. Nearest-neighbor candidate and bounded 2-opt descent.
  const remaining=roundTrip?original.slice(1):original.slice(1,-1),greedy=[0];
  while(remaining.length){
    const from=greedy.at(-1);
    let best=0;
    for(let i=1;i<remaining.length;i++) if(distances[from][remaining[i]]<distances[from][remaining[best]]) best=i;
    greedy.push(remaining.splice(best,1)[0]);
  }
  if(!roundTrip) greedy.push(n-1);
  function improve(order){
    order=[...order];
    for(let pass=0;pass<100;pass++){
      let gain=epsilon,start=-1,end=-1;
      for(let i=1;i<n-(roundTrip?1:2);i++) for(let j=i+1;j<n-(roundTrip?0:1);j++){
        const [a,b,c,d]=[order[i-1],order[i],order[j],order[(j+1)%n]];
        const delta=distances[a][b]+distances[c][d]-distances[a][c]-distances[b][d];
        if(delta>gain){gain=delta;start=i;end=j;}
      }
      if(start<0) break;
      order.splice(start,end-start+1,...order.slice(start,end+1).reverse());
    }
    return order;
  }
  const candidates=[original,improve(original),improve(greedy)];
  let best=original,after=before;
  for(const candidate of candidates){
    const km=length(candidate);
    if(km<after-epsilon){best=candidate;after=km;}
  }
  return {before,after,changed:before-after>epsilon,ids:best.map(i=>places[i].id)};
}
