import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root));
const page=read('index.html').toString();
const seen=new Map();
const visit=(raw,base=root)=>{
 const url=new URL(raw,base);
 if(url.origin!==root.origin||!url.pathname.startsWith(root.pathname))return;
 const relative=url.pathname.slice(root.pathname.length);
 const key=relative+url.search;
 if(seen.has(key))return;
 const bytes=read(relative);
 seen.set(key,{path:relative,bytes:bytes.length,gzip:gzipSync(bytes).length});
 if(!relative.endsWith('.js')&&!relative.endsWith('.mjs'))return;
 // Only static ESM declarations; dynamic imports are deliberately excluded.
 const source=bytes.toString();
 const re=/^[ \t]*(?:import[ \t]+(?:[\w$]+[ \t]*,[ \t]*)?(?:\{[^}]*\}|\*[ \t]+as[ \t]+[\w$]+|[\w$]+)[ \t\r\n]+from[ \t]*['"]([^'"]+)['"]|export[ \t]+(?:\{[^}]*\}|\*(?:[ \t]+as[ \t]+[\w$]+)?)[ \t\r\n]+from[ \t]*['"]([^'"]+)['"]|import[ \t]*['"]([^'"]+)['"])/gm;
 for(const match of source.matchAll(re))visit(match[1]??match[2]??match[3],url);
};
for(const tag of page.matchAll(/<(?:script|link)\b[^>]*>/g)){
 const text=tag[0];
 if(/type="module"|rel="stylesheet"|rel="modulepreload"/.test(text)){
  const src=text.match(/(?:src|href)="([^"]+)"/)?.[1];
  if(src)visit(src.startsWith('/')?'.'+src:src);
 }
}
const rows=[...seen.values()];
const totals=rows.reduce((t,r)=>({bytes:t.bytes+r.bytes,gzip:t.gzip+r.gzip}),{bytes:0,gzip:0});
assert.ok(rows.some(r=>r.path==='data/catalog-compact.js'));
assert.ok(!rows.some(r=>r.path==='data/catalog.js'),'Full editorial catalogue must not be in the startup graph');
assert.ok(rows.some(r=>r.path==='data/place-video-counts.js'));
assert.ok(!rows.some(r=>r.path==='data/videos.js'||r.path==='vk-videos.js'),'Full video catalogue and renderer must be loaded on demand');
assert.ok(!rows.some(r=>r.path==='data/search-index.js'),'Full site-search index must remain off the homepage static dependency graph');
assert.ok(!rows.some(r=>r.path==='data/place-sources.js'||r.path==='data/visit-readiness.js'),'Detailed evidence must remain on demand');
assert.ok(totals.bytes<=1_600_000,'Homepage startup CSS/JS exceeded 1.6 MB uncompressed; review before increasing');
assert.ok(totals.gzip<=420_000,'Homepage startup CSS/JS exceeded 420 KB estimated gzip; review before increasing');
const duplicates=Object.entries(rows.reduce((m,r)=>(m[r.path]=(m[r.path]??0)+1,m),{})).filter(([,n])=>n>1);
assert.deepEqual(duplicates,[],'A startup module is imported using more than one URL; align module versions');
console.log(JSON.stringify({staticRequests:rows.length,...totals,duplicates,largest:rows.sort((a,b)=>b.bytes-a.bytes).slice(0,8)},null,2));
// This is a static estimate, not the actual transfer size or LCP on a live server.
