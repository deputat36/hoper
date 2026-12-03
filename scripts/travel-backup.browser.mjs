// Real browser transfer between two independent localhost origins. No deployment.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,stat,mkdtemp,rm} from 'node:fs/promises';
import {resolve,extname,sep,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import catalog from '../data/catalog.js';
import {transferKeys} from '../travel-backup.js';
import {bookmarkKey,stopKey,roundTripKey} from '../trip.js';
import {libraryKey,tripModeKey} from '../trip-library.js';
import {timeKey} from '../trip-time.js';
import {dayPlanKey} from '../trip-days.js';
import {expenseKey} from '../trip-expenses.js';
import {tripEventKey} from '../trip-events.js';
const root=process.env.PUBLIC_STAGE?resolve(process.env.PUBLIC_STAGE):fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'};
async function server(){
 const s=createServer(async(req,res)=>{
  try{
   assert(['GET','HEAD'].includes(req.method));
   const url=new URL(req.url,'http://127.0.0.1');
   let p=resolve(root,'.'+decodeURIComponent(url.pathname));
   assert(p===resolve(root)||p.startsWith(resolve(root)+sep));
   if((await stat(p)).isDirectory())p=join(p,'index.html');
   const data=await readFile(p);
   res.writeHead(200,{'Content-Type':types[extname(p)]||'application/octet-stream','Cache-Control':'no-store'});
   res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(404);res.end('Not found');}
 });
 await new Promise((ok,bad)=>{s.once('error',bad);s.listen(0,'127.0.0.1',ok)});
 return {origin:'http://127.0.0.1:'+s.address().port,close:()=>new Promise(ok=>s.close(ok))};
}
const [a,b,c]=catalog.places.map(p=>p.id).slice(0,3);
assert(a&&b&&c);
const initial={
 [bookmarkKey]:JSON.stringify([a,b]),[stopKey]:JSON.stringify([a,b]),[roundTripKey]:'1',[tripModeKey]:'pd',
 [timeKey]:JSON.stringify({visits:{[a]:60},breaks:5,road:30,roadSignature:'fixture'}),
 [dayPlanKey]:JSON.stringify({boundaries:[b],settings:{[a]:{start:'09:00',end:'17:00',date:'2026-12-03',arrivals:{[a]:'10:00'},breaks:10,road:null,signature:''}}}),
 [expenseKey]:JSON.stringify({visits:{[a]:10000},extras:{food:20000}}),
 [tripEventKey]:'{"event-fixture":60}'
};
const dirs=await mkdtemp(join(tmpdir(),'travel-browser-'));
let old,next,browser;
try{
 old=await server();next=await server();browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,acceptDownloads:true});
 const external=[],writes=[],errors=[];
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=req.url();
  if(![old.origin,next.origin].some(o=>url===o||url.startsWith(o+'/'))){external.push(url);return route.abort();}
  if(!['GET','HEAD'].includes(req.method())){writes.push(req.method());return route.abort();}
  await route.continue();
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 const status=()=>page.locator('#backup-status').textContent();
 async function expectStatus(pattern){await page.waitForFunction(p=>new RegExp(p).test(document.querySelector('#backup-status').textContent),pattern)}
 const state=()=>page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),transferKeys);
 const visit=async origin=>{await page.goto(origin+'/travel-backup/');await page.locator('#backup-download').waitFor();};
 const choose=async path=>{await page.locator('#backup-file').setInputFiles(path);};
 await visit(old.origin);
 await page.evaluate(async entries=>{
  for(const [k,v] of Object.entries(entries))localStorage.setItem(k,v);
  localStorage.setItem('unrelated','private-fixture');
  const {createTripLibrary}=await import('/trip-library.js');
  if(!createTripLibrary(()=>localStorage).save('Поездка на Хопёр').ok)throw Error('fixture save');
 },initial);
 const before=await state();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile horizontal overflow');
 const download=page.waitForEvent('download');await page.locator('#backup-download').click();
 const file=join(dirs,'backup.json');await (await download).saveAs(file);
 const raw=await readFile(file,'utf8');assert(!raw.includes('private-fixture'));
 assert.deepEqual(JSON.parse(raw).values,before);
 await visit(next.origin);
 assert(Object.values(await state()).every(v=>v===null),'Origins share storage unexpectedly');
 await choose(file);await expectStatus('Проверка пройдена');assert(Object.values(await state()).every(v=>v===null),'Preview wrote storage');
 await page.locator('#backup-apply').click();await expectStatus('Данные объединены');assert.deepEqual(await state(),before);
 await page.reload();assert.deepEqual(await state(),before);
 // Existing target draft is not overwritten; unrelated key stays local.
 await page.evaluate(({stopKey,bookmarkKey,libraryKey,c})=>{localStorage.setItem(stopKey,JSON.stringify([c]));localStorage.setItem(bookmarkKey,JSON.stringify([c]));localStorage.removeItem(libraryKey);localStorage.setItem('unrelated','target-fixture')},{stopKey,bookmarkKey,libraryKey,c});
 await choose(file);await expectStatus('Проверка пройдена');
 await page.locator('#backup-apply').click();await expectStatus('Данные объединены');
 const merged=await state();assert.equal(merged[stopKey],JSON.stringify([c]));assert.deepEqual(JSON.parse(merged[bookmarkKey]),[c,a,b]);assert.equal(JSON.parse(merged[libraryKey]).trips.length,1);
 await choose(file);await expectStatus('Проверка пройдена');await page.locator('#backup-apply').click();await expectStatus('Данные объединены');assert.deepEqual(await state(),merged);
 assert.equal(await page.evaluate(()=>localStorage.getItem('unrelated')),'target-fixture');
 // Invalid payload must never change existing state.
 await page.locator('#backup-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"schema":"invalid"}')});
 await expectStatus('Не удалось проверить файл');assert(!(await page.locator('#backup-preview').isVisible()));assert.deepEqual(await state(),merged);
 // A second tab changes the same origin after preview.
 await choose(file);await expectStatus('Проверка пройдена');
 const tab=await ctx.newPage();await tab.goto(next.origin+'/travel-backup/');await tab.evaluate(({key,value})=>localStorage.setItem(key,value),{key:bookmarkKey,value:JSON.stringify([c])});
 const edited=await state();await page.locator('#backup-apply').click();await expectStatus('Данные изменились');assert.deepEqual(await state(),edited);await tab.close();
 await visit(old.origin);assert.deepEqual(await state(),before);
 assert.equal(await page.evaluate(()=>localStorage.getItem('unrelated')),'private-fixture');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);
 // Real mobile application entry point, served from the staged artifact when configured.
 await page.goto(old.origin+'/#planner');
 await page.locator('#trip-library-open').click();
 await page.locator('#trip-library-dialog[open]').waitFor();
 await page.locator('#trip-library-dialog a[href="/travel-backup/"]').click();
 await page.waitForURL(old.origin+'/travel-backup/');
 await page.locator('#backup-download').waitFor();
 assert.deepEqual(await state(),before);
 assert.deepEqual(writes,[]);
 console.log('Actual planner dialog → backup page: OK');
 console.log('Travel backup mobile browser: isolated origins, real download/import, reload, merge, repeat, invalid input, stale preview and no external transmission: OK');
 await ctx.close();
}finally{await browser?.close();await old?.close();await next?.close();await rm(dirs,{recursive:true,force:true});}
