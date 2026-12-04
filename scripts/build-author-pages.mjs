import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {renderAuthorPages} from '../author-pages.js';
import {renderVideoSection} from '../vk-videos.js';
import {domain,previousDomain} from './site-origin.mjs';
export async function buildAuthorPages(catalog,data){
  const pages=renderAuthorPages(data,catalog,renderVideoSection,domain);
  const sitemap=new URL('../sitemap.xml',import.meta.url);
  let xml=await readFile(sitemap,'utf8');
  for(const [path,html] of Object.entries(pages)){
    const dir=new URL('..'+path,import.meta.url);
    await mkdir(dir,{recursive:true});
    await writeFile(new URL('index.html',dir),html);
    if(domain!==previousDomain)xml=xml.replaceAll('<url><loc>'+previousDomain+path+'</loc></url>','');
    const loc='<loc>'+domain+path+'</loc>';
    if(!xml.includes(loc))xml=xml.replace('</urlset>','<url>'+loc+'</url></urlset>');
  }
  await writeFile(sitemap,xml);
}
