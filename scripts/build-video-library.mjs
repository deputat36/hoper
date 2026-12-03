import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {libraryRows,libraryOptions} from '../video-library.js';
import {renderVideoCard} from '../vk-videos.js';
import {renderLibraryPage} from './video-library-render.mjs';
import {domain,previousDomain} from './site-origin.mjs';
export async function buildVideoLibrary(catalog,data){
  const rows=libraryRows(data,catalog),dir=new URL('../video/',import.meta.url);
  await mkdir(dir,{recursive:true});
  await writeFile(new URL('index.html',dir),renderLibraryPage(rows,libraryOptions(rows),v=>renderVideoCard(v,data)));
  const sitemap=new URL('../sitemap.xml',import.meta.url);
  let xml=await readFile(sitemap,'utf8');
  if(domain!==previousDomain)xml=xml.replaceAll('<url><loc>'+previousDomain+'/video/</loc></url>','');
  const entry='<url><loc>'+domain+'/video/</loc></url>';
  if(rows.length&&!xml.includes(entry))xml=xml.replace('</urlset>',entry+'</urlset>');
  if(!rows.length)xml=xml.replace(entry,'');
  await writeFile(sitemap,xml);
}
