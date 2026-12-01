// Validate the relation-only release in a temporary Git worktree.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {relationLabels} from '../relation-core.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const run=(cwd,cmd,args)=>execFileSync(cmd,args,{cwd,encoding:'utf8',maxBuffer:64*1024*1024});
const read=(cwd,path)=>readFile(join(cwd,path),'utf8');
const parse=s=>JSON.parse(s.slice(s.indexOf('export default ')+15).trim().replace(/;$/,''));
const patch=JSON.parse(await read(root,'docs/release-117-relations.json'));
assert.equal(patch.relations.length,12);
assert.equal(patch.create.length+patch.update.length,0);
const head=run(root,'git',['rev-parse','HEAD']).trim();
const beforeStatus=run(root,'git',['status','--porcelain']);
const temp=await mkdtemp(join(tmpdir(),'hoper-relations-117-')),work=join(temp,'checkout'),patchPath=join(temp,'patch.json');
let added=false;
try{
 run(root,'git',['worktree','add','--detach',work,head]);added=true;
 const catalog=parse(await read(work,'data/catalog.js'));
 const prior=JSON.parse(await read(work,'data/place-visits.json'));
 await writeFile(patchPath,JSON.stringify({...patch,base:head}));
 const preflight=JSON.parse(run(work,'node',['scripts/check-research-patch.mjs',patchPath]));
 assert(preflight.ok,JSON.stringify(preflight.errors));
 console.log('Release 117 preflight warnings: '+JSON.stringify(preflight.warnings));
 const preview=run(work,'python',['scripts/apply-release.py',patchPath]);
 assert.match(preview,/Preview: \d+ file\(s\)\./);
 assert.deepEqual(JSON.parse(await read(work,'data/place-visits.json')),prior);
 const applied=run(work,'python',['scripts/apply-release.py',patchPath,'--write']);
 assert.match(applied,/Applied: \d+ file\(s\)\./);
 const after=JSON.parse(await read(work,'data/place-visits.json'));
 const sources=parse(await read(work,'data/place-sources.js'));
 assert.deepEqual(parse(await read(work,'data/catalog.js')),catalog,'Relation import changed catalog');
 const key=e=>JSON.stringify([e.from,e.to,e.type,e.source]);
 const priorKeys=new Set(prior.relations.map(key));
 assert.equal(after.relations.length,prior.relations.length+patch.relations.filter(e=>!priorKeys.has(key(e))).length);
 assert.deepEqual(after.places,prior.places,'Relation import changed place facts');
 for(const edge of patch.relations){
   assert(after.relations.some(e=>key(e)===key(edge)));
   const pair=[edge.from,edge.to].map(id=>catalog.places.find(p=>p.id===id));
   for(let i=0;i<2;i++){
     const place=pair[i],other=pair[1-i];
     const html=await read(work,place.path.slice(1)+'index.html');
     const block=html.match(/<!-- place-relations:start -->[\s\S]*?<!-- place-relations:end -->/)?.[0]??'';
     assert(block.includes('href="'+other.path+'"'),place.id+' missing reciprocal link');
     assert(block.includes(relationLabels[edge.type][i]),place.id+' missing relation label');
     assert(block.includes('evidence-'+edge.source),place.id+' missing relation evidence');
     assert(sources[place.id].some(s=>s.url===after.sources[edge.source].url),place.id+' missing public source');
   }
 }
 const entity=run(work,'node',['scripts/check-entity-core.mjs']);
 const site=run(work,'python',['scripts/check-site.py']);
 assert.match(site,/0 warnings; 0 errors/);
 const second=run(work,'python',['scripts/apply-release.py',patchPath,'--write']);
 assert.match(second,/Applied: 0 file\(s\)\./,'Repeated import changed files');
 console.log(entity.trim(),site.trim().split('\n').at(-1));
 console.log('Relation release preview: '+prior.relations.length+' -> '+after.relations.length+' editorial relations.');
}finally{
 if(added)run(root,'git',['worktree','remove','--force',work]);
 await rm(temp,{recursive:true,force:true});
 assert.equal(run(root,'git',['status','--porcelain']),beforeStatus,'Preview altered original checkout');
}
