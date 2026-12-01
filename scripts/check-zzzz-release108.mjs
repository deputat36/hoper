import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:64*1024*1024});
const read=path=>readFile(path,'utf8');
const parseModule=s=>JSON.parse(s.slice(s.indexOf('export default ')+15).trim().replace(/;$/,''));
const patch=JSON.parse(await read('docs/release-108-places.json'));
const plan=JSON.parse(await read('docs/release-108-integration.json'));
assert.equal(patch.create.length,13);
assert.equal(patch.update.length,2);
assert.equal(patch.create.reduce((n,e)=>n+Object.keys(e.facts).length,0),33);
assert.equal(patch.update.reduce((n,e)=>n+Object.keys(e.facts).length,0),2);
assert.equal(Object.keys(patch.sources).length,12);
const head=run('git',['rev-parse','HEAD']).trim();
patch.base=head;
const temp=await mkdtemp(join(tmpdir(),'hoper-release108-'));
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
 const site=run('python',['scripts/check-site.py']);
 assert.match(site,/0 warnings; 0 errors/);
 const catalog=parseModule(await read('data/catalog.js'));
 const finalRegistry=parseModule(await read('data/entity-registry.js'));
 const search=parseModule(await read('data/search-index.js'));
 const sourceIndex=parseModule(await read('data/place-sources.js'));
 const visits=JSON.parse(await read('data/place-visits.json'));
 const sitemap=await read('sitemap.xml');
 const csv=await read('data/places.csv');
 assert.equal(catalog.places.length,353);
 assert.equal(new Set(catalog.places.map(p=>p.id)).size,353);
 assert.equal(catalog.places.filter(p=>p.area==='Романовский район').length,19);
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
 for(const e of patch.update)for(const [field,fact] of Object.entries(e.facts)){
  assert.deepEqual(visits.places[e.id].facts[field],fact);
  assert(sourceIndex[e.id].some(x=>x.url===visits.sources[fact.source].url));
 }
 for(const e of patch.relations)assert(visits.relations.some(x=>x.from===e.from&&x.to===e.to&&x.type===e.type&&x.source===e.source));
 const nat=catalog.places.find(p=>p.id==='romanovka-nativity-church');
 const bob=catalog.places.find(p=>p.id==='bobylevka-trinity-church');
 assert(nat.intro.includes('святителя Луки')&&nat.see.includes('2026'));
 assert(bob.intro.includes('Львовых')&&bob.see.includes('Веселовского'));
 const lib=catalog.places.find(p=>p.id==='saratov-romanovka-luke-museum');
 assert.equal(lib.category,'culture');assert.equal(lib.official,'https://xn---64-6cdadj8dplidv5f.xn--p1ai/%D0%BE-%D0%B1%D0%B8%D0%B1%D0%BB%D0%B8%D0%BE%D1%82%D0%B5%D0%BA%D0%B5/');
 assert((await read('mesta/saratov-romanovka-luke-museum/index.html')).includes('Library'));
 assert.equal(plan.routes.length,2);
 assert(plan.routes.every(r=>r.status.endsWith('_research_only')||r.status==='organized_group_route_research'));
 for(const c of plan.coordinateCandidates)assert(c.status!=='published');
 const before=run('git',['diff','--binary']);
 run('node',['scripts/build-place-cards.mjs']);
 assert.equal(run('git',['diff','--binary']),before,'Generated output changed on a second pass');
 const second=run('python',['scripts/apply-release.py',patchPath,'--write']);
 assert.match(second,/Applied: 0 file\(s\)\./,'Release patch is not idempotent');
 const paths=[...new Set([
  ...run('git',['diff','--name-only']).trim().split(/\r?\n/).filter(Boolean),
  ...run('git',['ls-files','--others','--exclude-standard']).trim().split(/\r?\n/).filter(Boolean)
 ])].sort();
 for(const path of paths){
  let base='';try{base=run('git',['show','HEAD:'+path]);}catch{}
  const value=await read(path);
  let start=0;while(start<base.length&&start<value.length&&base[start]===value[start])start++;
  let tail=0;while(tail<base.length-start&&tail<value.length-start&&base[base.length-tail-1]===value[value.length-tail-1])tail++;
  const replacement=value.slice(start,value.length-tail),chunks=[];
  for(let i=0;i<replacement.length;i+=4000)chunks.push(replacement.slice(i,i+4000));
  console.log('RELEASE108_META '+JSON.stringify({path,start,end:base.length-tail,chunks:chunks.length,untracked:base.length===0}));
  for(let i=0;i<chunks.length;i++)console.log('RELEASE108_CHUNK '+JSON.stringify({path,i,text:chunks[i]}));
 }
 console.log('Release 108: 13 places, 35 facts including two enriched cards, 12 sources, five relations, two research-only itineraries; catalogue, search, sitemap, Schema.org, source links, coordinates and idempotency passed. Exported '+paths.length+' generated files.');
} finally {
 await rm(temp,{recursive:true,force:true});
}
