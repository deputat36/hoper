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
 // Snapshot every changed and new file, including new pages.
 const paths=()=>[...new Set([...run('git',['diff','--name-only']).trim().split('\n').filter(Boolean),...run('git',['ls-files','--others','--exclude-standard']).trim().split('\n').filter(Boolean)])].sort();
 const snapshot=async()=>Object.fromEntries(await Promise.all(paths().map(async p=>[p,await read(p)])));
 const changes=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(p=>a[p]!==b[p]);
 let before=await snapshot();
 run('node',['scripts/build-place-cards.mjs']);
 let after=await snapshot(), changed=changes(before,after);
 console.log('RELEASE104_SECOND_PASS '+JSON.stringify(changed));
 if(changed.length){
  before=after;run('node',['scripts/build-place-cards.mjs']);after=await snapshot();
  const third=changes(before,after);
  assert.equal(third.length,0,'Generator did not converge: '+third.join(', '));
 }
 console.log(run('python',['scripts/check-site.py']));
 // Export only the minimal contiguous replacement for each file; the caller
 // validates the original bytes against the base blob before committing.
 for(const [path,value] of Object.entries(after)){
  let base='';try{base=run('git',['show','HEAD:'+path]);}catch{}
  let start=0;while(start<base.length&&start<value.length&&base[start]===value[start])start++;
  let tail=0;while(tail<base.length-start&&tail<value.length-start&&base[base.length-tail-1]===value[value.length-tail-1])tail++;
  const replacement=value.slice(start,value.length-tail);
  const chunks=[];for(let i=0;i<replacement.length;i+=4000)chunks.push(replacement.slice(i,i+4000));
  console.log('RELEASE104_META '+JSON.stringify({path,start,end:base.length-tail,chunks:chunks.length,untracked:base.length===0}));
  for(let i=0;i<chunks.length;i++)console.log('RELEASE104_CHUNK '+JSON.stringify({path,i,text:chunks[i]}));
 }
 console.log('Release 104 preview: '+patch.create.length+' new places, '+patch.update.length+' updated places, source links, search and sitemap validated.');
} finally{
 run('git',['restore','--worktree','--','.']);
 const newFiles=run('git',['ls-files','--others','--exclude-standard','-z']).split('\0').filter(Boolean);
 for(const path of newFiles)await rm(path,{force:true});
 await rm(tmp,{recursive:true,force:true});
}
assert.equal(run('git',['status','--porcelain']).trim(),'','Preview left uncommitted changes');
