import {readFile,writeFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {validateRecommendationHolds} from '../journey-recommendations.js';
const keys=['hours','season','booking','permit','restrictions','tickets','age','checkin','contacts','accessibility'];
const data=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const holds=validateRecommendationHolds(catalog,data,JSON.parse(await readFile(new URL('../data/recommendation-holds.json',import.meta.url),'utf8')));
const rows=Object.fromEntries(Object.entries(data.places).map(([id,p])=>[id,[...new Set([...keys,...(holds.has(id)?[holds.get(id).field]:[])])].filter(k=>p.facts?.[k]&&data.sources[p.facts[k].source]).map(k=>{
  const fact=p.facts[k],src=data.sources[fact.source];
  return {key:k,text:fact.text,source:fact.source,label:src.label,url:src.url,checked:src.checked,...(holds.get(id)?.field===k?{safetyHold:true}:{}),...(fact.phone?{phone:fact.phone}:{})};
})]).filter(([,rows])=>rows.length));
await writeFile(new URL('../data/visit-readiness.js',import.meta.url),'// Generated from data/place-visits.json by scripts/build-visit-readiness.mjs.\nexport default '+JSON.stringify(rows,null,2)+';\n');
