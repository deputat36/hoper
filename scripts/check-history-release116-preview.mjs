// Temporary release preview, isolated from the working checkout.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const run=(cwd,cmd,args)=>execFileSync(cmd,args,{cwd,encoding:'utf8',maxBuffer:64*1024*1024});
const read=(cwd,path)=>readFile(join(cwd,path),'utf8');
const parse=s=>JSON.parse(s.slice(s.indexOf('export default ')+15).trim().replace(/;$/,''));
const patch=JSON.parse(await read(root,'docs/release-116-history.json'));
const head=run(root,'git',['rev-parse','HEAD']).trim();
const beforeStatus=run(root,'git',['status','--porcelain']);
const temp=await mkdtemp(join(tmpdir(),'hoper-history-116-')),work=join(temp,'checkout');
const changed=()=>[...new Set([
 ...run(work,'git',['diff','--name-only']).trim().split(/\r?\n/).filter(Boolean),
 ...run(work,'git',['ls-files','--others','--exclude-standard']).trim().split(/\r?\n/).filter(Boolean)
])].sort();
const snapshot=async()=>Object.fromEntries(await Promise.all(changed().map(async p=>[p,await read(work,p)])));
let added=false;
try{
 run(root,'git',['worktree','add','--detach',work,head]);added=true;
 const catalog=parse(await read(work,'data/catalog.js'));
 const visits=JSON.parse(await read(work,'data/place-visits.json'));
 const people=JSON.parse(await read(work,'data/historical-people.json'));
 const timeline=JSON.parse(await read(work,'data/historical-timeline.json'));
 const priorPeople=people.people.length,priorTimeline=timeline.events.length;
 const previousSummary='Музыкальное наследие композитора объединяет Ивановку Тамбовской области и памятное место в селе Красном Воронежской области.';
 function evidence(placeId,field){
   assert(catalog.places.some(p=>p.id===placeId),'Missing place '+placeId);
   const fact=visits.places[placeId]?.facts?.[field];
   assert(fact?.text&&visits.sources[fact.source]?.url,'Missing evidence '+placeId+'/'+field);
   return fact;
 }
 for(const p of patch.people.create){
   for(const link of p.links)evidence(link.placeId,link.fact);
   const existing=people.people.find(x=>x.id===p.id);
   if(existing)assert.deepEqual(existing,p,'Person conflict '+p.id);
   else people.people.push(p);
 }
 for(const p of patch.people.update){
   const existing=people.people.find(x=>x.id===p.id);assert(existing,p.id);
   assert([previousSummary,p.summary].includes(existing.summary),'Summary conflict '+p.id);
   existing.summary=p.summary;
   for(const link of p.appendLinks){
     evidence(link.placeId,link.fact);
     const old=existing.links.find(x=>x.placeId===link.placeId&&x.kind===link.kind);
     if(old)assert.deepEqual(old,link,'Link conflict '+p.id);
     else existing.links.push(link);
   }
 }
 for(const e of patch.timeline.create){
   evidence(e.placeId,e.fact);
   const old=timeline.events.find(x=>x.id===e.id);
   if(old)assert.deepEqual(old,e,'Timeline conflict '+e.id);
   else timeline.events.push(e);
 }
 assert.equal(new Set(people.people.map(p=>p.id)).size,people.people.length);
 assert.equal(new Set(timeline.events.map(e=>e.id)).size,timeline.events.length);
 await writeFile(join(work,'data/historical-people.json'),JSON.stringify(people,null,2)+'\n');
 await writeFile(join(work,'data/historical-timeline.json'),JSON.stringify(timeline,null,2)+'\n');
 run(work,'node',['scripts/build-place-cards.mjs']);
 const entity=run(work,'node',['scripts/check-entity-core.mjs']);
 const site=run(work,'python',['scripts/check-site.py']);
 assert.match(site,/0 warnings; 0 errors/);
 const search=parse(await read(work,'data/search-index.js'));
 const sitemap=await read(work,'sitemap.xml');
 const timelinePage=await read(work,'istoriya/index.html');
 for(const record of [...patch.people.create,...patch.people.update]){
   const person=people.people.find(p=>p.id===record.id);
   const path='/lyudi/'+person.id.slice(7)+'/';
   const page=await read(work,path.slice(1)+'index.html');
   assert(page.includes('id="'+person.id+'"')&&page.includes('https://schema.org'));
   assert(sitemap.includes('<loc>https://prikhoperye.tosborisoglebsk.ru'+path+'</loc>'));
   assert(search.some(x=>x.id===person.id&&x.path===path));
   for(const link of person.links){
     const place=catalog.places.find(p=>p.id===link.placeId);
     assert(page.includes('href="'+place.path+'"'));
     assert((await read(work,place.path.slice(1)+'index.html')).includes('href="'+path+'"'));
   }
 }
 for(const event of patch.timeline.create){
   const place=catalog.places.find(p=>p.id===event.placeId);
   assert(timelinePage.includes('id="'+event.id+'"'));
   assert(search.some(x=>x.id===event.id&&x.path==='/istoriya/#'+event.id));
   assert((await read(work,place.path.slice(1)+'index.html')).includes('href="/istoriya/#'+event.id+'"'));
 }
 const first=await snapshot();
 run(work,'node',['scripts/build-place-cards.mjs']);
 assert.deepEqual(await snapshot(),first,'Generation is not reproducible');
 console.log(entity.trim(),site.trim().split('\n').at(-1));
 console.log('History release preview: '+priorPeople+' -> '+people.people.length+' people, '+priorTimeline+' -> '+timeline.events.length+' timeline entries.');
 // Temporary UTF-8 export for connector-only handoff. No publication or credentials.
 if(process.env.GITHUB_HEAD_REF==='research/history-links-116'){
   const paths=Object.keys(first);
   console.log('HOPER116_EXPORT '+JSON.stringify({head,count:paths.length}));
   for(const path of paths){
     let base='',blob=null;
     try{blob=run(work,'git',['rev-parse','HEAD:'+path]).trim();base=run(work,'git',['show','HEAD:'+path]);}catch{assert.equal(blob,null);}
     const value=first[path];
     let start=0;while(start<base.length&&start<value.length&&base[start]===value[start])start++;
     let tail=0;while(tail<base.length-start&&tail<value.length-start&&base[base.length-tail-1]===value[value.length-tail-1])tail++;
     const replacement=value.slice(start,value.length-tail),chunks=[];
     for(let i=0;i<replacement.length;){
       let end=Math.min(i+4000,replacement.length);
       if(end<replacement.length&&/[\uD800-\uDBFF]/.test(replacement[end-1]))end--;
       chunks.push(replacement.slice(i,end));i=end;
     }
     console.log('HOPER116_META '+JSON.stringify({path,blob,start,end:base.length-tail,baseLength:base.length,newLength:value.length,chunks:chunks.length}));
     for(let i=0;i<chunks.length;i++)console.log('HOPER116_CHUNK '+JSON.stringify({path,i,text:chunks[i]}));
   }
   console.log('HOPER116_EXPORT_END '+paths.length);
 }
}finally{
 if(added)run(root,'git',['worktree','remove','--force',work]);
 await rm(temp,{recursive:true,force:true});
 assert.equal(run(root,'git',['status','--porcelain']),beforeStatus,'Preview altered original checkout');
}
