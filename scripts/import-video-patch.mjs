// Import a confirmed public VK record. Never reads private editor storage.
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual as equal} from 'node:util';
import catalog from '../data/catalog.js';
import data from '../data/videos.js';
import {validateVideoCatalog,parseVkVideoSource} from '../vk-videos.js';
const root=new URL('../',import.meta.url);
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const require=(ok,msg)=>{if(!ok)throw Error(msg);};
const exact=(o,required,optional=[])=>o&&typeof o==='object'&&!Array.isArray(o)&&required.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>required.includes(k)||optional.includes(k));
const vkUrl=s=>{try{const u=new URL(s);return u.protocol==='https:'&&['vk.com','www.vk.com','m.vk.com','vkvideo.ru','www.vkvideo.ru','vk.ru','www.vk.ru'].includes(u.hostname)&&!u.username&&!u.password&&!u.port?u:null;}catch{return null;}};
const identity=s=>{const p=parseVkVideoSource(s);return p.oid+'_'+p.id;};
const args=process.argv.slice(2);
require(args.length===1||args.length===2&&args[1]==='--write','Usage: node scripts/import-video-patch.mjs PATCH [--write]');
const raw=await readFile(args[0]);require(raw.length<=128*1024,'Patch too large');
const p=JSON.parse(raw);
require(exact(p,['schema','base','kind','id','previous','record'])&&p.schema==='prikhoperye-video-patch-v1','Invalid patch');
require(p.base===git('rev-parse','HEAD'),'Catalog revision changed');
require(['contributors','videos','playlists'].includes(p.kind)&&/^[a-z0-9][a-z0-9-]{1,63}$/.test(p.id),'Invalid type or ID');
require(!['__proto__','prototype','constructor'].includes(p.id),'Reserved ID');
const r=p.record,kind=p.kind;
const old=kind==='contributors'?(Object.hasOwn(data.contributors,p.id)?data.contributors[p.id]:null):(data[kind]||[]).find(x=>x.id===p.id)??null;
if(kind==='contributors'){
 require(exact(r,['name','publicProfile'],['projectName','projectDescription','profileUrl'])&&typeof r.name==='string'&&r.name.trim()&&typeof r.publicProfile==='boolean','Invalid contributor');
 const profile=r.profileUrl?vkUrl(r.profileUrl):null;
 require(!r.profileUrl||profile&&!profile.search&&!profile.hash,'Invalid profile URL');
 require(!old?.publicProfile||r.publicProfile,'Profile removal needs separate cleanup');
 const norm=s=>s.trim().toLocaleLowerCase('ru').replaceAll('ё','е');
 require(!Object.entries(data.contributors).some(([id,a])=>id!==p.id&&norm(a.name)===norm(r.name)),'Possible duplicate author');
}else if(kind==='playlists'){
 require(exact(r,['id','title','contributorId','url','receivedAt','accessStatus'])&&r.id===p.id,'Invalid playlist');
 const u=vkUrl(r.url);require(u&&!u.search&&!u.hash&&/^\/video\/playlist\/-?[1-9]\d*_[1-9]\d*\/?$/.test(u.pathname),'Use public playlist URL');
 require(typeof r.title==='string'&&r.title.trim()&&r.receivedAt<=new Date().toISOString().slice(0,10),'Invalid playlist metadata');
}else{
 require(exact(r,['id','title','description','source','contributorId','placeIds','routeIds','playlistIds','published','externalOnly','order'],['durationSeconds'])&&r.id===p.id&&r.externalOnly===true,'Invalid video');
 const u=vkUrl(r.source);require(u&&!u.search&&!u.hash&&/^\/video-?[1-9]\d*_[1-9]\d*\/?$/.test(u.pathname),'Use public direct URL');
 require(!old||identity(old.source)===identity(r.source),'Original video changed');
}
if(equal(old,r)){console.log('No changes.');process.exit(0);}
require(equal(old,p.previous),'Published record changed');
const next=structuredClone(data);
if(kind==='contributors')next.contributors[p.id]=r;
else{next[kind]??=[];if(old)next[kind]=next[kind].map(x=>x.id===p.id?r:x);else next[kind].push(r);}
validateVideoCatalog(next,catalog.places,catalog.routes);
if(args[1]==='--write'){
 require(!git('status','--porcelain'),'Use clean release checkout');
 // Serialize data only. Formatting changes in this legacy JS file are expected.
 await writeFile(new URL('../data/videos.js',import.meta.url),'// Editorial VK video catalogue. Video files remain hosted by VK.\nexport default '+JSON.stringify(next,null,2)+';\n');
 console.log('Registry written. Regenerate pages and check diff before PR.');
}else console.log('Preview only: '+p.id);
