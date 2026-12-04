import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
for (const [family, weight] of [['Manrope','200 800'], ['Onest','100 900']]) {
  const name = family.toLowerCase();
  for (const subset of ['cyrillic-ext','cyrillic','latin-ext','latin']) {
    const path = `fonts/${name}-${subset}-wght-normal.woff2`;
    const data = readFileSync(new URL('../'+path, import.meta.url));
    assert.equal(data.subarray(0,4).toString(), 'wOF2', path);
    const face = css.split('@font-face').find(x => x.includes('./'+path));
    assert.ok(face && face.includes('font-family: "'+family+'"') && face.includes('font-weight: '+weight) && face.includes('unicode-range:') && face.includes('font-display: swap'), path);
  }
  assert.match(readFileSync(new URL('../fonts/'+name+'-OFL.txt', import.meta.url),'utf8'), /SIL Open Font License/);
}
assert.match(css, /--serif: "Guide Serif"/);
assert.match(css, /\.wordmark \{[^}]*font: 400 26px\/1\.03 var\(--serif\); letter-spacing: -\.031em;/);
assert.match(css, /--heading: "Manrope"/);
assert.match(css, /--sans: "Onest"/);
assert.match(css, /h1, h2, h3 \{ font-family: var\(--heading\)/);
console.log('Typography assets and brand wordmark: OK');
