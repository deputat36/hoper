// Release 104: exercise the existing generator in a clean CI checkout.
// This test does not publish or leave generated changes behind.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:32*1024*1024});
const read=async path=>readFile(path,'utf8');
const parseModule=s=>JSON.parse(s.slice(s.indexOf('export default ')+15).trim().replace(/;$/,''));
assert.equal(run('git',['status','--porcelain']).trim(),'','Preview needs a clean checkout');
const patch=JSON.parse(await read('docs/release-104-places.json'));
const plan=JSON.parse(await read('docs/release-104-integration.json'));
const registryPath='data/entity-registry.js';
const tmp=await mkdtemp(join(tmpdir(),'hoper-104-'));
try {
 patch.base=run('git',['rev-parse','HEAD']).trim();
 const registry=parseModule(await read(registryPath));
 const original=parseModule(await read('data/catalog.js'));
 const byId=new Map(original.places.map(p=>[p.id,p]));
 for(const entry of patch.create){
  assert(!byId.has(entry.id),'Duplicate place ID '+entry.id);
  assert(!original.places.some(p=>p.name===entry.place.name&&p.locality===entry.place.locality),'Duplicate place name '+entry.id);
  assert(!Object.hasOwn(registry.placeProfiles,entry.id),'Existing profile '+entry.id);
  registry.placeProfiles[entry.id]=plan.registry.profiles[entry.id];
 }
 assert(registry.areas.some(a=>a.id===plan.registry.areaId));
 let seq=Math.max(...registry.localities.map(l=>Number(l.id.split('-').at(-1))));
 for(const name of plan.registry.localities){
  if(registry.localities.some(l=>l.areaId===plan.registry.areaId&&l.name===name))continue;
  registry.localities.push({id:'geo-locality-'+String(++seq).padStart(3,'0'),areaId:plan.registry.areaId,name,kind:'catalog_label'});
 }
 await writeFile(registryPath,'export default '+JSON.stringify(registry)+';\n');
 const file=join(tmp,'patch.json');await writeFile(file,JSON.stringify(patch));
 console.log(run('python',['scripts/apply-release.py',file,'--write']));
 const actual=parseModule(await read('data/catalog.js'));
 const visits=JSON.parse(await read('data/place-visits.json'));
 const sources=parseModule(await read('data/place-sources.js'));
 const search=parseModule(await read('data/search-index.js'));
 assert.equal(actual.places.length,original.places.length+patch.create.length);
 for(const entry of [...patch.create,...patch.update]){
  const place=actual.places.find(p=>p.id===entry.id);
  assert(place);
  const html=await read('mesta/'+entry.id+'/index.html');
  assert(html.includes('id="sources-h"'));
  assert(html.includes('https://prikhoperye.tosborisoglebsk.ru/mesta/'+entry.id+'/'));
  assert(search.some(s=>s.id==='place-'+entry.id));
  for(const [key,fact] of Object.entries(entry.facts)){
   assert.deepEqual(visits.places[entry.id].facts[key],fact);
   assert(sources[entry.id].some(s=>s.url===visits.sources[fact.source].url));
  }
  if(entry.place){
   assert.equal(place.nav,false);assert.equal(place.lat,null);assert.equal(place.lon,null);assert.equal(place.precision,'unknown');
  }
 }
 const sitemap=await read('sitemap.xml');
 for(const entry of patch.create)assert(sitemap.includes('https://prikhoperye.tosborisoglebsk.ru/mesta/'+entry.id+'/'));
 console.log(run('python',['scripts/check-site.py']));
 const before=run('git',['diff','--binary']);
 run('node',['scripts/build-place-cards.mjs']);
 assert.equal(run('git',['diff','--binary']),before,'Generated tracked files must be reproducible');
 console.log('Release 104 preview: '+patch.create.length+' new places, '+patch.update.length+' updated places, source links, search and sitemap validated.');
} finally{
 run('git',['restore','--worktree','--','.']);
 const newFiles=run('git',['ls-files','--others','--exclude-standard','-z']).split('\0').filter(Boolean);
 for(const path of newFiles)await rm(path,{force:true});
 await rm(tmp,{recursive:true,force:true});
}
assert.equal(run('git',['status','--porcelain']).trim(),'','Preview left uncommitted changes');
