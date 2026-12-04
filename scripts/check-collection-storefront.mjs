import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const html=read('podborki/index.html');
const cards=[...html.matchAll(/<li class="guide-list-item collection-tile">([\s\S]*?)<\/li>/g)];
assert.equal(cards.length,14);
const urls=new Set();
for(const [,card] of cards){const href=card.match(/<h3><a href="([^"]+)"/)?.[1];assert.ok(href&&!urls.has(href));urls.add(href);assert.ok(existsSync(new URL(href.slice(1)+'index.html',root)),href);const img=card.match(/<img src="([^"]+)"/)?.[1];assert.ok(img&&existsSync(new URL(img.slice(1),root)),img);if(img.startsWith('/media/photos/'))assert.match(card,/collection-credit[\s\S]*Оригинал[\s\S]*CC BY/);}
for(const path of ["/podborki/parki-i-skvery/","/podborki/s-palatkoy-na-hopre/","/podborki/splavy-po-hopru/","/podborki/geologiya-prikhoperya/","/podborki/sozdano-zhitelyami/"])assert.ok(urls.has(path),path);
console.log('Collection storefront: 14 unique destinations, local visual assets, photo credits');
