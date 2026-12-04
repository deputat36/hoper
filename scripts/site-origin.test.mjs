import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp, mkdir, cp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {siteOrigin,generatedSitemapPattern,previousDomain} from './site-origin.mjs';
const target='https://xn--e1aahydcee5b9d.xn--p1ai';
const xml=paths=>'<urlset>'+paths.map(p=>'<url><loc>'+p+'</loc></url>').join('')+'</urlset>';
test('CNAME parsing and strict hostname checks',()=>{
 assert.equal(siteOrigin('прихоперье.рф\n'),target);
 assert.equal(siteOrigin('xn--e1aahydcee5b9d.xn--p1ai'),target);
 for(const bad of ['','https://example.ru','example.ru/path','example.ru:443','a..ru','a.ru\nb.ru','user@example.ru','localhost','-bad.ru','foo.ru?x=1'])assert.throws(()=>siteOrigin(bad),undefined,bad);
});
test('sitemap pattern scopes section and exact hosts',()=>{
 const source=xml([previousDomain+'/stati/',target+'/stati/a/',target+'/mesta/a/','https://prikhoperyeXtosborisoglebskXru/stati/a/']);
 const rest=source.replace(generatedSitemapPattern('/stati/(?:[a-z0-9-]+/)?',target),'');
 assert.equal(rest,xml([target+'/mesta/a/','https://prikhoperyeXtosborisoglebskXru/stati/a/']));
});
test('real article and history generators use both origins and remain repeatable',async()=>{
 for(const origin of [previousDomain,target]){
  const dir=await mkdtemp(join(tmpdir(),'hoper-origin-'));
  try{
   await mkdir(join(dir,'scripts'));
   await writeFile(join(dir,'CNAME'),new URL(origin).hostname+'\n');
   for(const name of ['site-origin.mjs','article-pages.mjs','history-pages.mjs','history-core.mjs'])await cp(new URL('./'+name,import.meta.url),join(dir,'scripts',name));
   const a=await import(pathToFileURL(join(dir,'scripts','article-pages.mjs')).href);
   const h=await import(pathToFileURL(join(dir,'scripts','history-pages.mjs')).href);
   const article={path:'/stati/fixture/',title:'Тест',summary:'Описание',category:'История',places:[],relatedPeople:[],relatedHistory:[],relatedRoutes:[],sections:[]};
   const person={path:'/lyudi/fixture/',id:'fixture',name:'Тест',summary:'Описание',role:'История',aliases:[],links:[]};
   const directory=section=>'<html><head><title>Раздел</title><meta name="description" content="Раздел"><link rel="canonical" href="'+origin+section+'"><meta property="og:url" content="'+origin+section+'"><meta property="og:title" content="Раздел"><meta property="og:image" content="'+origin+'/media/brand-mark.png"></head><body><main id="guide-content"></main><footer class="site-foot"></footer></body></html>';
   for(const [html,path] of [[a.renderArticlePage(directory('/stati/'),article),article.path],[h.renderPersonPage(directory('/lyudi/'),person),person.path]]){
    assert(html.includes('rel="canonical" href="'+origin+path+'"'));
    assert(html.includes('property="og:url" content="'+origin+path+'"'));
    assert(html.includes(origin+'/media/brand-mark.png'));
    if(origin===target)assert(!html.includes(previousDomain));
   }
   const before=xml([origin+'/',origin+'/lyudi/',previousDomain+'/lyudi/obsolete/',previousDomain+'/stati/',previousDomain+'/stati/obsolete/',origin+'/stati/fixture/']);
   const patch=s=>h.patchHistorySitemap(a.patchArticleSitemap(s,[article]),[person]);
   const after=patch(before);
   assert.equal(after,patch(after));
   assert.equal(after,xml([origin+'/',origin+'/lyudi/',origin+person.path,origin+'/stati/',origin+article.path]));
  }finally{await rm(dir,{recursive:true,force:true});}
 }
});

test('author directory, author profile and video library keep new canonical and breadcrumbs',async()=>{
 for(const origin of [previousDomain,target]){
  const dir=await mkdtemp(join(tmpdir(),'hoper-media-origin-'));
  try{
   await mkdir(join(dir,'scripts'));
   await writeFile(join(dir,'CNAME'),new URL(origin).hostname+'\n');
   await writeFile(join(dir,'package.json'),'{"type":"module"}');
   for(const name of ['site-origin.mjs','video-library-render.mjs'])await cp(new URL('./'+name,import.meta.url),join(dir,'scripts',name));
   await cp(new URL('../author-pages.js',import.meta.url),join(dir,'author-pages.js'));
   const {renderAuthorPages}=await import(pathToFileURL(join(dir,'author-pages.js')).href);
   const {renderLibraryPage}=await import(pathToFileURL(join(dir,'scripts','video-library-render.mjs')).href);
   const pages=renderAuthorPages({contributors:{fixture:{publicProfile:true,name:'Автор',projectName:'Проект',projectDescription:'Описание'}},videos:[],playlists:[{contributorId:'fixture',title:'Private editorial lead',url:'https://vk.com/video/playlist/fixture'}]},{places:[],routes:[]},()=>'',origin);
   for(const html of Object.values(pages))assert.doesNotMatch(html,/playlists-h|Private editorial lead|\/video\/playlist\//);
   pages['/video/']=renderLibraryPage([],{},()=>{throw Error('unexpected card')});
   for(const [path,html] of Object.entries(pages)){
    assert(html.includes('rel="canonical" href="'+origin+path+'"'));
    assert(html.includes('property="og:url" content="'+origin+path+'"'));
    assert(html.includes('property="og:image" content="'+origin+'/media/brand-mark.png"'));
    assert(html.includes('"item":"'+origin+path+'"'));
    if(origin===target)assert(!html.includes(previousDomain));
   }
   assert.equal(Object.keys(pages).length,3);
  }finally{await rm(dir,{recursive:true,force:true});}
 }
});
