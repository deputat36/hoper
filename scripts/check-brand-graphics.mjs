import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const css=read('style.css'), guide=read('guide.css');
for (const name of ["history","museums","nature","culture","leisure","stay","route","pin","compass","map","calendar","video","photo","food","services"]) {
  const svg=read('media/brand/'+name+'.svg');
  assert.ok(svg.includes('viewBox="0 0 24 24"')&&svg.includes('stroke-width="1.7"')&&svg.includes('stroke-linecap="round"'),name);
  assert.ok(!/<script|<image|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(svg),name);
}
assert.ok(read('media/brand/river-lines.svg').includes('stroke-opacity=".12"'));
for(const s of [css,guide])for(const m of s.matchAll(/url\("\.\/media\/brand\/([^"]+)"\)/g))assert.ok(read('media/brand/'+m[1]).includes('<svg'),m[1]);
assert.match(css,/\.wordmark \{[^}]*var\(--serif\)/);
console.log('Brand graphics: local vector assets, consistent stroke, preserved wordmark');
