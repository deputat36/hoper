// Preview the reviewed research package in a detached disposable Git worktree.
// Never modify the CI checkout; safe to run alongside other release checks.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const run=(cwd,cmd,args)=>execFileSync(cmd,args,{cwd,encoding:'utf8',maxBuffer:64*1024*1024});
const read=(cwd,path)=>readFile(join(cwd,path),'utf8');
const parse=s=>{const marker='export default ';const offset=s.indexOf(marker);assert(offset>=0,'Missing module export');return JSON.parse(s.slice(offset+marker.length).trim().replace(/;$/,''));};
assert.deepEqual(parse('// Generated module\nexport default {"ok":true};\n'),{ok:true});
const patch=JSON.parse(await read(root,'docs/release-108-places.json'));
const plan=JSON.parse(await read(root,'docs/release-108-integration.json'));
const profiles=plan.profiles;
assert.equal(patch.create.length,13);
assert.equal(patch.update.length,2);
assert.equal(patch.create.reduce((n,e)=>n+Object.keys(e.facts).length,0),33);
assert.equal(patch.update.reduce((n,e)=>n+Object.keys(e.facts).length,0),2);
assert.equal(Object.keys(patch.sources).length,12);
const head=run(root,'git',['rev-parse','HEAD']).trim();
const beforeStatus=run(root,'git',['status','--porcelain']);
const temp=await mkdtemp(join(tmpdir(),'hoper-romanovsky-'));
const work=join(temp,'checkout'),patchPath=join(temp,'patch.json');
let added=false;
try{
  run(root,'git',['worktree','add','--detach',work,head]);added=true;
  const baseline=parse(await read(work,'data/catalog.js'));
  const baselineIds=new Set(baseline.places.map(p=>p.id));
  const baselineVisits=JSON.parse(await read(work,'data/place-visits.json'));
  // Reconcile against current checked-out revision. The original reviewed base
  // is not changed on disk; apply-release still checks conflicting facts/IDs.
  for(const entry of patch.update){
    assert(baselineIds.has(entry.id),'Missing update target: '+entry.id);
    for(const [key,fact] of Object.entries(entry.facts)){
      const current=baselineVisits.places[entry.id]?.facts?.[key];
      assert([fact,entry.previous_facts?.[key]].some(value=>JSON.stringify(value)===JSON.stringify(current)),
        'Review stale fact before applying: '+entry.id+'/'+key);
    }
  }
  // A later reviewed geography release may enrich this one existing CREATE.
  // Prove the entire original identity/record plus the exact sourced delta;
  // replay it as an UPDATE only in this disposable test, never in production.
  const geoId='saratov-podgornoe-archangel-church';
  const geoEntry=patch.create.find(e=>e.id===geoId);
  assert(geoEntry,'Missing historical CREATE fixture');
  const geoRecord=baseline.places.find(p=>p.id===geoId);
  const hasReviewedGeo=geoRecord?.precision==='place';
  let replayPatch={...patch,base:head};
  if(hasReviewedGeo){
    assert.deepEqual(geoRecord,{
      path:'/mesta/'+geoId+'/',lat:51.667384,lon:42.810664,distanceKm:59.44,
      precision:'place',nav:false,official:'',visual:'',intents:[],...geoEntry.place
    },'Unexpected changes to historical CREATE record');
    const baselineSources=parse(await read(work,'data/place-sources.js'));
    assert(baselineSources[geoId].some(s=>s.url==='https://sobory.ru/article/?object=12540'&&s.label.includes('координаты')));
    for(const [key,fact] of Object.entries(geoEntry.facts))assert.deepEqual(baselineVisits.places[geoId].facts[key],fact);
    const related=geoEntry.related??[];
    assert.equal(new Set(related).size,related.length);
    assert(related.every(id=>id!==geoId&&baselineIds.has(id)));
    replayPatch={...replayPatch,create:patch.create.filter(e=>e.id!==geoId),
      update:[...patch.update,{id:geoId,facts:geoEntry.facts}]};
  }
  await writeFile(patchPath,JSON.stringify(replayPatch));
  const registry=parse(await read(work,'data/entity-registry.js'));
  for(const [id,key] of Object.entries(profiles)){
    assert(!registry.placeProfiles[id]||registry.placeProfiles[id]===key,'Profile conflict '+id);
    registry.placeProfiles[id]=key;
  }
  let seq=Math.max(...registry.localities.map(l=>Number(l.id.split('-').at(-1))));
  for(const name of plan.localities){
    if(registry.localities.some(l=>l.areaId===plan.areaId&&l.name===name))continue;
    registry.localities.push({id:'geo-locality-'+String(++seq).padStart(3,'0'),areaId:plan.areaId,name,kind:'catalog_label'});
  }
  await writeFile(join(work,'data/entity-registry.js'),'export default '+JSON.stringify(registry)+';\n');
  const preflight=JSON.parse(run(work,'node',['scripts/check-research-patch.mjs',patchPath]));
  assert(preflight.ok,JSON.stringify(preflight.errors));
  console.log('Release 108 preflight warnings: '+JSON.stringify(preflight.warnings));
  const preview=run(work,'python',['scripts/apply-release.py',patchPath]);
  assert.match(preview,/Preview: \d+ file\(s\)\./);
  assert.deepEqual(parse(await read(work,'data/catalog.js')),baseline,'Preview modified catalog');
  const applied=run(work,'python',['scripts/apply-release.py',patchPath,'--write']);
  assert.match(applied,/Applied: \d+ file\(s\)\./);
  const catalog=parse(await read(work,'data/catalog.js'));
  const visits=JSON.parse(await read(work,'data/place-visits.json'));
  const sources=parse(await read(work,'data/place-sources.js'));
  const search=parse(await read(work,'data/search-index.js'));
  const sitemap=await read(work,'sitemap.xml');
  const csv=await read(work,'data/places.csv');
  const domain='https://'+(await read(work,'CNAME')).trim();
  assert.equal(catalog.places.length,baseline.places.length+patch.create.filter(e=>!baselineIds.has(e.id)).length);
  assert.equal(new Set(catalog.places.map(p=>p.id)).size,catalog.places.length);
  assert.equal(catalog.places.filter(p=>p.area==='Романовский район').length,baseline.places.filter(p=>p.area==='Романовский район').length+patch.create.filter(e=>!baselineIds.has(e.id)).length);
  for(const entry of [...patch.create,...patch.update]){
    const p=catalog.places.find(p=>p.id===entry.id);
    assert(p,entry.id);
    const html=await read(work,'mesta/'+p.id+'/index.html');
    for(const [key,fact] of Object.entries(entry.facts)){
      assert.deepEqual(visits.places[p.id].facts[key],fact);
      assert(sources[p.id].some(s=>s.url===visits.sources[fact.source].url),p.id+' source');
      assert(html.includes('evidence-'+fact.source),p.id+' public evidence');
    }
    assert(search.some(s=>s.id==='place-'+p.id&&s.path===p.path),p.id+' search');
    assert(sitemap.includes('<loc>'+domain+p.path+'</loc>'),p.id+' sitemap');
    assert(csv.includes(p.id+';'),p.id+' CSV');
    if(profiles[p.id]){
      assert.equal(p.nav,false);
      if(p.id===geoId&&hasReviewedGeo)assert.deepEqual(p,geoRecord,'Historical replay must preserve the reviewed geo record');
      else{assert.equal(p.precision,'unknown');assert.equal(p.lat,null);assert.equal(p.lon,null);}
      assert.equal(registry.placeProfiles[p.id],profiles[p.id]);
      assert(registry.localities.some(l=>l.areaId===plan.areaId&&l.name===p.locality));
    }else{
      const old=baseline.places.find(x=>x.id===p.id);
      for(const field of ['lat','lon','precision','nav','address','access'])assert.deepEqual(p[field],old[field],p.id+' '+field);
    }
  }
  for(const edge of patch.relations)assert(visits.relations.some(e=>JSON.stringify(e)===JSON.stringify(edge)));
  assert.equal(plan.routes.length,2);
  assert(plan.routes.every(r=>r.status.endsWith('_research_only')||r.status==='organized_group_route_research'));
  assert(plan.coordinateCandidates.every(c=>c.status!=='published'));
  const entity=run(work,'node',['scripts/check-entity-core.mjs']);
  const site=run(work,'python',['scripts/check-site.py']);
  assert.match(site,/0 warnings; 0 errors/);
  const second=run(work,'python',['scripts/apply-release.py',patchPath,'--write']);
  assert.match(second,/Applied: 0 file\(s\)\./,'Repeated import changed files');
  console.log(preview.trim().split('\n').at(-1),applied.trim().split('\n').at(-1),second.trim());
  console.log(entity.trim(),site.trim().split('\n').at(-1));
  console.log('Romanovsky release preview OK: '+catalog.places.length+' places; sources, search, sitemap, CSV, profiles, coordinates, relations and repeat import verified.');
}finally{
  if(added)run(root,'git',['worktree','remove','--force',work]);
  await rm(temp,{recursive:true,force:true});
  assert.equal(run(root,'git',['status','--porcelain']),beforeStatus,'Preview altered original checkout');
}
