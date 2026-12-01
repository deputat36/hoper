import {readFile,writeFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import registry from '../data/entity-registry.js';
import localityPages from '../data/locality-pages.js';
import videoData from '../data/videos.js';
import {patchAreaIds,buildSearchIndex,serializeSearchIndex,decode} from './search-index-model.mjs';
import {providerRows,providerSearchRows} from './provider-core.mjs';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const write=(p,v)=>writeFile(new URL('../'+p,import.meta.url),v);
const eventData=JSON.parse(await read('data/events.json'));
const geography=patchAreaIds(await read('territorii/index.html'),registry);
await write('territorii/index.html',geography);
const sitemap=await read('sitemap.xml');
const guidePaths=[...sitemap.matchAll(/<loc>https:\/\/[^/]+(\/(?:podborki|temy)\/[^/]+\/)\<\/loc>/g)].map(m=>m[1]);
const guides=[];
for(const path of guidePaths){
 const page=await read(path.slice(1)+'index.html');
 const title=page.match(/<h1(?:\s[^>]*)?>([^<]+)<\/h1>/)?.[1];
 const description=page.match(/<meta name="description" content="([^"]+)"/)?.[1];
 if(!title||!description)throw Error('Missing searchable guide metadata '+path);
 guides.push([path,decode(title),decode(description)]);
}
const providers=providerRows(JSON.parse(await read('data/providers.json')),catalog,JSON.parse(await read('data/place-visits.json')));
const rows=buildSearchIndex(catalog,registry,eventData,videoData,geography,guides,localityPages,providerSearchRows(providers));
await write('data/search-index.js',serializeSearchIndex(rows));
console.log('Public search index: '+rows.length+' entries.');
