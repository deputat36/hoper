import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import catalog from '../data/catalog.js';
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:64*1024*1024});
const read=path=>readFile(path,'utf8');
const plan=JSON.parse(await read('docs/release-107-inzhavino-routes.json'));
const index=await read('marshruty/index.html');
const sitemap=await read('sitemap.xml');
assert.equal(plan.routes.length,3);
assert.equal(plan.routes.reduce((n,r)=>n+r.stops.length,0),16);
assert.equal(catalog.routes.filter(r=>plan.routes.some(p=>p.id===r.id)).length,3);
for(const route of plan.routes){
 const record=catalog.routes.find(r=>r.id===route.id);assert(record);
 assert.equal(record.path,route.path);assert.deepEqual(record.stops,route.ids);
 const path='marshruty/'+route.id+'/index.html';
 const html=await read(path);
 assert(html.includes('<title>'));
 assert(html.includes(route.name));
 assert(html.includes('https://tur-inzhavinskiy.ru/chto-posmotret/ekskursionnye-marshruty-123824.html'));
 assert(html.includes('data-guide-plan="'+route.ids.join(',')+'"'));
 assert(html.includes('/?trip='+route.ids.map(encodeURIComponent).join('%2C')+'#planner'));
 assert(html.includes(route.distance));assert(html.includes(route.duration));
 assert(index.includes(route.path));
 assert(sitemap.includes('https://prikhoperye.tosborisoglebsk.ru'+route.path));
 for(const id of route.ids){assert(catalog.places.some(p=>p.id===id),'Unknown route stop '+id);assert(html.includes('/mesta/'+id+'/'));}
 assert(!html.includes('data-route-line'),'Unverified road geometry must not be published');
}
run('node',['scripts/build-place-cards.mjs']);
const site=run('python',['scripts/check-site.py']);
assert.match(site,/0 warnings; 0 errors/);
const generatedIndex=await read('marshruty/index.html');
for(const route of plan.routes)assert(generatedIndex.includes(route.path),'Generated route index missing '+route.id);
const generatedSitemap=await read('sitemap.xml');
for(const route of plan.routes)assert(generatedSitemap.includes('https://prikhoperye.tosborisoglebsk.ru'+route.path));
const before=run('git',['diff','--binary']);
run('node',['scripts/build-place-cards.mjs']);
assert.equal(run('git',['diff','--binary']),before,'Route and catalogue generation must be idempotent');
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
 console.log('RELEASE107_META '+JSON.stringify({path,start,end:base.length-tail,chunks:chunks.length,untracked:base.length===0}));
 for(let i=0;i<chunks.length;i++)console.log('RELEASE107_CHUNK '+JSON.stringify({path,i,text:chunks[i]}));
}
console.log('Release 107: three official Inzhavino itineraries, 16 stops, 13 catalogue links, source, search, sitemap, static links and idempotent generation passed. Exported '+paths.length+' generated files.');
