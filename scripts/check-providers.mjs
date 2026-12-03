import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import index from '../data/search-index.js';
import {validateProviders,providerRows,providerSearchRows} from './provider-core.mjs';
import {renderProviderDirectory,patchPlaceServices} from './provider-pages.mjs';
import {preparePortalIndex,searchPortal} from '../search-portal-core.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const data=JSON.parse(await read('data/providers.json')),visits=JSON.parse(await read('data/place-visits.json')),rows=providerRows(data,catalog,visits);
const directory=await read('uslugi/index.html');
assert.equal(renderProviderDirectory(directory,rows),directory);
for(const o of rows.organizations){assert(directory.includes('id="'+o.id+'"'));assert(directory.includes(o.evidence.url));}
for(const s of rows.services){
 assert(directory.includes('id="'+s.id+'"'));
 const page=await read(s.place.path.slice(1)+'index.html');
 assert(page.includes('/uslugi/#'+s.id));assert.equal(patchPlaceServices(page,s.placeId,rows),page);
 for(const f of s.facts)assert(directory.includes(f.evidence.url));
 const expected=visits.places[s.placeId].action;
 if(expected){
  assert.equal(s.action.label,expected.label);
  assert.deepEqual(s.action.evidence,visits.sources[expected.source]);
  const article=directory.split('id="'+s.id+'">')[1].split('</article>')[0];
  assert(article.includes('class="button outline" href="'+s.action.evidence.url+'"'));
 }

}
for(const entry of providerSearchRows(rows))assert.deepEqual(index.find(x=>x.id===entry.id),entry);
const withoutAction=structuredClone(visits);
delete withoutAction.places[data.services[0].placeId].action;
const noActionRows=providerRows(data,catalog,withoutAction);
assert.equal(noActionRows.services[0].action,null);
const noActionArticle=renderProviderDirectory(directory,noActionRows).split('id="'+data.services[0].id+'">')[1].split('</article>')[0];
assert(!noActionArticle.includes('class="button outline"'));
const search=preparePortalIndex(index);
assert(searchPortal(search,{q:'прокат велосипеда',kind:'service'}).rows.some(x=>x.id==='svc-hoper-bike-rental'));
assert(searchPortal(search,{q:'Хопёрский заповедник',kind:'organization'}).rows.some(x=>x.id==='org-hoper-reserve'));
for(const mutate of [s=>s.providerId='bad',s=>s.factKeys=['missing'],s=>s.placeId='bad',s=>s.id=data.services[1].id]){
 const broken=structuredClone(data);mutate(broken.services[0]);assert.throws(()=>validateProviders(broken,catalog,visits),/Providers:/);
}
assert((await read('sitemap.xml')).includes('/uslugi/'));
console.log('Providers: '+rows.organizations.length+' organizations, '+rows.services.length+' activities; evidence references, backlinks, search and regeneration passed.');
