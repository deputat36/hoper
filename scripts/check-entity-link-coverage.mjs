// Read-only coverage of the validated entity graph. No invented editorial links.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import registry from '../data/entity-registry.js';
import mediaCatalog from '../data/videos.js';
import {buildEntityGraph} from './entity-core.mjs';
const json=async name=>JSON.parse(await readFile(new URL('../data/'+name+'.json',import.meta.url),'utf8'));
const [visits,eventCatalog,providerCatalog,navigationCatalog,historicalCatalog,timelineCatalog,articleCatalog]=await Promise.all(
 ['place-visits','events','providers','navigation-points','historical-people','historical-timeline','articles'].map(json));
const compare=(a,b)=>a.localeCompare(b,'ru');
const semantic=new Set(['editorial','publishedRoute','person','timeline','article','service','organization']);
function classify(edge,neighbor){
 if(edge.type==='part_of')return null;
 if(neighbor.kind==='route')return neighbor.published===true?'publishedRoute':'draftRoute';
 if(edge.origin==='editorial'&&neighbor.kind==='place')return 'editorial';
 if(neighbor.kind==='media')return neighbor.mediaKind==='photo'?'photo':'video';
 return {person:'person',historical_event:'timeline',article:'article',service:'service',
 organization:'organization',navigation_point:'navigation',event_occurrence:'event'}[neighbor.kind]??'other';
}
export function auditGraph(catalog,graph){
 const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
 const adjacency=new Map(catalog.places.map(p=>[p.id,[]]));
 for(const e of graph.edges){
   assert(nodes.has(e.from)&&nodes.has(e.to),'Missing endpoint');
   for(const [id,other] of [[e.from,e.to],[e.to,e.from]])if(adjacency.has(id)){
     const neighbor=nodes.get(other),type=classify(e,neighbor);
     if(type)adjacency.get(id).push({type,id:other,label:neighbor.label,path:neighbor.path??null,relation:e.type,source:e.source??null});
   }
 }
 const localityKey=p=>JSON.stringify([p.region,p.area,p.locality]);
 const groups=new Map();
 for(const p of catalog.places){
   const key=localityKey(p);
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(p);
 }
 const rows=catalog.places.map(p=>{
   const links=adjacency.get(p.id).sort((a,b)=>compare(a.type,b.type)||compare(a.id,b.id));
   const types=[...new Set(links.map(l=>l.type))];
   const noNonGeo=types.every(t=>t==='draftRoute');
   const noSemantic=!types.some(t=>semantic.has(t));
   // Same catalogue locality is only a research lead, not a proven relationship.
   const peers=(groups.get(localityKey(p))??[]).filter(q=>q.id!==p.id).map(q=>q.id).sort(compare);
   return {id:p.id,name:p.name,region:p.region,area:p.area,locality:p.locality,category:p.category,
     path:p.path??null,types,links,noNonGeo,noSemantic,sameLocalityPeerCount:peers.length,
     sameLocalityCandidates:peers.slice(0,8)};
 }).sort((a,b)=>compare(a.region,b.region)||compare(a.area,b.area)||compare(a.locality,b.locality)||compare(a.name,b.name)||compare(a.id,b.id));
 const summarize=list=>({places:list.length,noNonGeo:list.filter(r=>r.noNonGeo).length,
   noSemantic:list.filter(r=>r.noSemantic).length,
   coverage:Object.fromEntries([...new Set(list.flatMap(r=>r.types))].sort(compare).map(t=>[t,list.filter(r=>r.types.includes(t)).length]))});
 const grouped=key=>[...new Set(rows.map(r=>r[key]))].sort(compare).map(value=>({[key]:value,...summarize(rows.filter(r=>r[key]===value))}));
 return {graph:{nodes:graph.nodes.length,edges:graph.edges.length},summary:summarize(rows),
   byRegion:grouped('region'),byCategory:grouped('category'),
   queue:rows.filter(r=>r.noSemantic).sort((a,b)=>Number(b.noNonGeo)-Number(a.noNonGeo)||b.sameLocalityPeerCount-a.sameLocalityPeerCount||compare(a.id,b.id)),
   rows};
}
const fixture={places:[
 {id:'a',name:'А',region:'Р',area:'О',locality:'С',category:'history'},
 {id:'b',name:'Б',region:'Р',area:'О',locality:'С',category:'history'},
 {id:'c',name:'В',region:'Р',area:'О',locality:'Т',category:'nature'},
 {id:'d',name:'Г',region:'Р',area:'О',locality:'Т',category:'nature'}
]};
const fixtureGraph={nodes:[...fixture.places.map(p=>({id:p.id,label:p.name,kind:'place'})),
 {id:'geo',label:'Село',kind:'catalog_locality'},
 {id:'draft',label:'Черновик',kind:'route',published:false},
 {id:'route',label:'Маршрут',kind:'route',published:true},
 {id:'photo',label:'Фото',kind:'media',mediaKind:'photo'}],
 edges:[{from:'a',to:'geo',type:'part_of'},
 {from:'draft',to:'a',type:'route_stop'},
 {from:'route',to:'b',type:'route_stop'},
 {from:'photo',to:'c',type:'depicts'},
 {from:'b',to:'d',type:'historical_connection',origin:'editorial',source:'fixture'}]};
const test=auditGraph(fixture,fixtureGraph);
assert.equal(test.summary.places,4);
assert.equal(test.summary.noNonGeo,1);
assert.equal(test.summary.noSemantic,2);
assert.equal(test.summary.coverage.editorial,2);
assert.equal(test.summary.coverage.publishedRoute,1);
assert.equal(test.rows.find(r=>r.id==='a').sameLocalityCandidates[0],'b');
assert.equal(test.rows.find(r=>r.id==='c').noSemantic,true);
assert.equal(test.rows.find(r=>r.id==='c').noNonGeo,false);
assert.equal(test.queue.length,2);
const graph=buildEntityGraph(catalog,visits,registry,{strict:true,eventCatalog,providerCatalog,navigationCatalog,mediaCatalog,historicalCatalog,timelineCatalog,articleCatalog});
const report=auditGraph(catalog,graph);
assert.equal(report.rows.length,catalog.places.length);
assert.equal(report.queue.length,report.summary.noSemantic);
assert(report.summary.noNonGeo<=report.summary.noSemantic);
for(const groups of [report.byRegion,report.byCategory])for(const field of ['places','noNonGeo','noSemantic'])
 assert.equal(groups.reduce((sum,g)=>sum+g[field],0),report.summary[field]);
for(const row of report.rows)assert(row.sameLocalityCandidates.every(id=>id!==row.id));
if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2));
else {
 console.log('Entity link coverage (not a public link or SEO audit; recorded events are not necessarily upcoming): '+JSON.stringify(report.summary));
 console.table(report.byRegion.map(({coverage,...r})=>r));
}
