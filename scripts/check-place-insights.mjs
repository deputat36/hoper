import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import catalog from '../data/catalog.js';
import data from '../data/place-features.js';
import context from '../data/place-insights-context.js';
import { placeInsights, renderPlaceInsights } from '../place-insights.js';
import { patchPlaceInsightsPage, snapshotDate } from './place-insights-page.mjs';
assert.equal(snapshotDate({a:{checked:'2026-11-28'},b:{checked:'2026-11-29'},c:{checked:'2026-02-30'}}),'2026-11-29');
assert.throws(()=>snapshotDate({}),/without dated sources/);

const asOf='2026-11-29';
const options={asOf};
const get=id=>catalog.places.find(p=>p.id===id);
assert.deepEqual(context,Object.fromEntries(catalog.places.filter(p=>Object.hasOwn(data.records,p.id)).map(p=>[p.id,{id:p.id,category:p.category,distanceKm:p.distanceKm??null}])));
const sol=placeInsights(get('kalinino-solnechny'),options);
assert(sol.current.some(f=>f.key==='day_visit' && f.recordedValue===true));
assert(sol.collections.some(c=>c.id==='day-visit'));
const sunny = get('kalinino-solnechny');
for (const mode of ['page','detail']) {
  const markup = renderPlaceInsights(sunny,{asOf:'2026-12-03',mode});
  assert.equal((markup.match(/class="insight-condition"/g)??[]).length,3);
  assert.equal((markup.match(/Условия доступа зависят от тарифа\./g)??[]).length,2);
  assert(markup.includes('платное дневное посещение без проживания'));
  assert(!renderPlaceInsights(sunny,{asOf:'2028-01-01',mode}).includes('insight-condition'));
}
const unsafe=structuredClone(data);
unsafe.records[sunny.id].pool.condition='<tag>';
assert(renderPlaceInsights(sunny,{asOf:'2026-12-03',dataset:unsafe}).includes('&lt;tag&gt;'));
const camp=placeInsights(get('hoper-reserve-camping'),options);
assert(camp.tips.some(t=>t.includes('разрешение')));
assert(camp.current.some(f=>f.key==='pets_allowed' && f.recordedValue===false));
assert(camp.current.some(f=>f.key==='fishing_allowed' && f.recordedValue===false));
const old=renderPlaceInsights(get('bsk-iceberg'),options);
assert(old.includes('Историческое сведение')&&!old.includes('insight-collections'));
const stale=renderPlaceInsights(get('hoper-reserve-camping'),{asOf:'2028-01-01'});
assert(stale.includes('Ранее требовалось разрешение')&&!stale.includes('insight-collections'));
const fixture='<html><nav><!-- place-sections:start --><nav class="place-sections"></nav><!-- place-sections:end -->\n<section>Content</section></html>';
const rendered=patchPlaceInsightsPage(fixture,get('kalinino-solnechny'),options);
assert.equal(patchPlaceInsightsPage(rendered,get('kalinino-solnechny'),options),rendered);
assert(!patchPlaceInsightsPage(rendered,{...get('kalinino-solnechny'),id:'unknown'},options).includes('place-insights:start'));
for(const place of catalog.places){
  const block=renderPlaceInsights(place,options);
  if(!block)continue;
  const page=await readFile(new URL('../mesta/'+place.id+'/index.html',import.meta.url),'utf8');
  const patched=patchPlaceInsightsPage(page,place,options);
  assert(patched.includes('data-place-insights="'+place.id+'"'),place.id);
  assert.equal(patchPlaceInsightsPage(patched,place,options),patched,place.id);
  for(const m of block.matchAll(/href="#evidence-([^"]+)"/g)) assert(page.includes('id="evidence-'+m[1]+'"'),place.id+' '+m[1]);
  const detail=renderPlaceInsights(place,{asOf,mode:'detail'});
  assert(detail.includes('id="detail-insights-h"')&&!detail.includes('data-place-insights='),place.id);
}
console.log('Place insights: source links, date states, contextual tips, context coverage and idempotent HTML patch checked.');
