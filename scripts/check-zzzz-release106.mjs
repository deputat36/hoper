import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:64*1024*1024});
const read=path=>readFile(path,'utf8');
const parseModule=s=>JSON.parse(s.slice(s.indexOf('export default ')+15).trim().replace(/;$/,''));
const patch=JSON.parse(await read('docs/release-106-places.json'));
const plan=JSON.parse(await read('docs/release-106-integration.json'));
assert.equal(patch.create.length,11);
assert.equal(patch.update.length,0);
assert.equal(patch.create.reduce((n,e)=>n+Object.keys(e.facts).length,0),34);
assert.equal(Object.keys(patch.sources).length,16);
const head=run('git',['rev-parse','HEAD']).trim();
patch.base=head;
const temp=await mkdtemp(join(tmpdir(),'hoper-release106-'));
const patchPath=join(temp,'patch.json');
await writeFile(patchPath,JSON.stringify(patch));
try {
 const registry=parseModule(await read('data/entity-registry.js'));
 for(const [id,key] of Object.entries(plan.profiles)){
  assert(!registry.placeProfiles[id]||registry.placeProfiles[id]===key,'Conflicting profile: '+id);
  registry.placeProfiles[id]=key;
 }
 let seq=Math.max(...registry.localities.map(l=>Number(l.id.split('-').at(-1))));
 for(const name of plan.localities){
  if(registry.localities.some(l=>l.areaId===plan.areaId&&l.name===name))continue;
  registry.localities.push({id:'geo-locality-'+String(++seq).padStart(3,'0'),areaId:plan.areaId,name,kind:'catalog_label'});
 }
 await writeFile('data/entity-registry.js','export default '+JSON.stringify(registry)+';\n');
 const applied=run('python',['scripts/apply-release.py',patchPath,'--write']);
 assert.match(applied,/Applied: \d+ file\(s\)\./);
 run('node',['scripts/build-place-cards.mjs']);
 run('python',['scripts/check-site.py']);
 const catalog=parseModule(await read('data/catalog.js'));
 const finalRegistry=parseModule(await read('data/entity-registry.js'));
 const search=parseModule(await read('data/search-index.js'));
 const sourceIndex=parseModule(await read('data/place-sources.js'));
 const visits=JSON.parse(await read('data/place-visits.json'));
 const sitemap=await read('sitemap.xml');
 const csv=await read('data/places.csv');
 assert.equal(catalog.places.length,340);
 const ids=new Set(catalog.places.map(p=>p.id));
 assert.equal(ids.size,340);
 for(const e of patch.create){
  const p=catalog.places.find(x=>x.id===e.id);assert(p,e.id);
  assert.equal(finalRegistry.placeProfiles[e.id],plan.profiles[e.id]);
  assert(finalRegistry.localities.some(l=>l.areaId===plan.areaId&&l.name===p.locality));
  assert.equal(p.nav,false);assert.equal(p.lat,null);assert.equal(p.lon,null);assert.equal(p.precision,'unknown');
  assert(sitemap.includes('https://prikhoperye.tosborisoglebsk.ru'+p.path));
  assert(csv.includes(e.id+';'));
  const html=await read('mesta/'+e.id+'/index.html');
  assert(html.includes(p.name));assert(html.includes('id="sources-h"'));
  assert(search.some(x=>x.id==='place-'+e.id&&x.path===p.path));
  for(const [field,fact] of Object.entries(e.facts)){
   assert.deepEqual(visits.places[e.id].facts[field],fact);
   assert(visits.sources[fact.source]);
   assert(sourceIndex[e.id].some(x=>x.url===visits.sources[fact.source].url));
   assert(html.includes('evidence-'+fact.source));
  }
 }
 assert.equal(catalog.places.filter(p=>p.area==='Инжавинский муниципальный округ').length,21);
 const lodging=catalog.places.find(p=>p.id==='tambov-inzhavino-russkaya-derevnya');
 assert.equal(lodging.category,'stay');assert.equal(lodging.lodgingType,'base');
 assert.equal(lodging.official,'https://russkayaderevna.ru/');
 assert(htmlText(await read('mesta/tambov-inzhavino-russkaya-derevnya/index.html'),'LodgingBusiness'));
 for(const e of patch.relations)assert(visits.relations.some(x=>x.from===e.from&&x.to===e.to&&x.type===e.type&&x.source===e.source));
 for(const c of plan.coordinateCandidates)assert(ids.has(c.id)&&c.status!=='published');
 assert.equal(plan.routes.length,4);
 assert(plan.routes.slice(0,3).every(r=>r.status==='official_route_research'&&r.source));
 const before=run('git',['diff','--binary']);
 run('node',['scripts/build-place-cards.mjs']);
 assert.equal(run('git',['diff','--binary']),before,'Generated output changed on a second pass');
 const second=run('python',['scripts/apply-release.py',patchPath,'--write']);
 assert.match(second,/Applied: 0 file\(s\)\./,'Release patch is not idempotent');
 const paths=[...new Set([
  ...run('git',['diff','--name-only']).trim().split(/\\r?\\n/).filter(Boolean),
  ...run('git',['ls-files','--others','--exclude-standard']).trim().split(/\\r?\\n/).filter(Boolean)
])].sort();
 for(const path of paths){
  let baseText='';try{baseText=run('git',['show','HEAD:'+path]);}catch{}
  const value=await read(path);
  let start=0;while(start<baseText.length&&start<value.length&&baseText[start]===value[start])start++;
  let tail=0;while(tail<baseText.length-start&&tail<value.length-start&&baseText[baseText.length-tail-1]===value[value.length-tail-1])tail++;
  const replacement=value.slice(start,value.length-tail),chunks=[];
  for(let i=0;i<replacement.length;i+=4000)chunks.push(replacement.slice(i,i+4000));
  console.log('RELEASE106_META '+JSON.stringify({path,start,end:baseText.length-tail,chunks:chunks.length,untracked:baseText.length===0}));
  for(let i=0;i<chunks.length;i++)console.log('RELEASE106_CHUNK '+JSON.stringify({path,i,text:chunks[i]}));
 }
 console.log('Release 106: 11 places, 34 facts, 16 linked sources plus 2 coordinate-evidence references, 3 relations, 4 route candidates; cards, profiles, search, sitemap, CSV, structured data, navigation safeguards and idempotency passed. Exported '+paths.length+' generated files.');

} finally {
 await rm(temp,{recursive:true,force:true});
}
function htmlText(html,needle){assert(html.includes(needle),'Missing structured data '+needle);return true;}
