import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import search from '../data/search-index.js';
import {articleRows,articleSearchRows} from './article-core.mjs';
import {renderArticleDirectory,renderArticlePage,patchPlaceArticles,patchArticleSitemap} from './article-pages.mjs';
import {labels,singular,preparePortalIndex,searchPortal} from '../search-portal-core.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');const json=async p=>JSON.parse(await read(p));
const data=await json('data/articles.json'),visits=await json('data/place-visits.json'),people=await json('data/historical-people.json'),timeline=await json('data/historical-timeline.json');
const rows=articleRows(data,catalog,visits,people,timeline),page=await read('stati/index.html');
assert.equal(renderArticleDirectory(page,rows),page);const sitemap=await read('sitemap.xml');assert.equal(patchArticleSitemap(sitemap,rows),sitemap);
for(const a of rows){const html=await read(a.path.slice(1)+'index.html');assert.equal(renderArticlePage(page,a),html);assert(html.includes('"@type":"Article"'));assert(page.includes('href="'+a.path+'"'));for(const p of a.places){const card=await read(p.path.slice(1)+'index.html');assert(card.includes('href="'+a.path+'"'));assert.equal(patchPlaceArticles(card,p.id,rows),card);}}
assert.deepEqual(search.filter(r=>r.kind==='article'),articleSearchRows(rows).sort((a,b)=>a.id.localeCompare(b.id,'en')));
assert(searchPortal(preparePortalIndex(search),{q:'Литературный Борисоглебск',kind:'article'}).rows.some(a=>a.id==='article-literary-borisoglebsk'));
for(const kind of Object.keys(labels))assert(singular[kind],kind);
assert.equal(singular.person,'Историческая личность');assert.equal(singular.history,'Историческое событие');
const bad=structuredClone(data);bad.articles[0].sections[0].facts[0].fact='__missing__';assert.throws(()=>articleRows(bad,catalog,visits,people,timeline),/Invalid article evidence/);
console.log('Articles: '+rows.length+' entries, validated source and entity links.');
