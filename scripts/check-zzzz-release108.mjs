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
  await writeFile(patchPath,JSON.stringify({...patch,base:head}));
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
      assert.equal(p.nav,false);assert.equal(p.precision,'unknown');assert.equal(p.lat,null);assert.equal(p.lon,null);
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
  // Temporarily export verified generated files against the exact CI merge revision.
  if(process.env.GITHUB_HEAD_REF==='research/romanovsky-108'){
    const paths=[...new Set([
      ...run(work,'git',['diff','--name-only']).trim().split(/\r?\n/).filter(Boolean),
      ...run(work,'git',['ls-files','--others','--exclude-standard']).trim().split(/\r?\n/).filter(Boolean)
    ])].sort();
    console.log('HOPER108_EXPORT '+JSON.stringify({head,count:paths.length}));
    for(const path of paths){
      let base='',blob=null;
      try{blob=run(work,'git',['rev-parse','HEAD:'+path]).trim();base=run(work,'git',['show','HEAD:'+path]);}catch{assert.equal(blob,null);}
      const value=await read(work,path);
      let start=0;while(start<base.length&&start<value.length&&base[start]===value[start])start++;
      let tail=0;while(tail<base.length-start&&tail<value.length-start&&base[base.length-tail-1]===value[value.length-tail-1])tail++;
      const replacement=value.slice(start,value.length-tail);
      const chunks=[];
      for(let i=0;i<replacement.length;){
        let end=Math.min(i+4000,replacement.length);
        if(end<replacement.length&&/[\uD800-\uDBFF]/.test(replacement[end-1]))end--;
        chunks.push(replacement.slice(i,end));i=end;
      }
      console.log('HOPER108_META '+JSON.stringify({path,blob,start,end:base.length-tail,baseLength:base.length,newLength:value.length,chunks:chunks.length}));
      for(let i=0;i<chunks.length;i++)console.log('HOPER108_CHUNK '+JSON.stringify({path,i,text:chunks[i]}));
    }
    console.log('HOPER108_EXPORT_END '+paths.length);
  }
  console.log('Romanovsky release preview OK: '+catalog.places.length+' places; sources, search, sitemap, CSV, profiles, coordinates, relations and repeat import verified.');
}finally{
  if(added)run(root,'git',['worktree','remove','--force',work]);
  await rm(temp,{recursive:true,force:true});
  assert.equal(run(root,'git',['status','--porcelain']),beforeStatus,'Preview altered original checkout');
}
