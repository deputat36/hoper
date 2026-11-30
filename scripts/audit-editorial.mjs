#!/usr/bin/env node
// Read-only editorial audit. No public data is modified.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {placeType,fields,resolvePlaceProfileKey} from './place-types.mjs';
import {canNavigate,hasMapPoint} from '../trip.js';
import {recordedFeatures} from '../features.js';

const visits=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const args=process.argv.slice(2);
const allowed=new Set(['--as-of','--out']);
for(let i=0;i<args.length;i+=2) {
  if(!allowed.has(args[i])||!args[i+1]||args[i+1].startsWith('--'))throw Error('Usage: node scripts/audit-editorial.mjs [--as-of YYYY-MM-DD] [--out file.json]');
}
const arg=key=>args.includes(key)?args[args.indexOf(key)+1]:undefined;
const asOf=arg('--as-of')??new Date().toISOString().slice(0,10);
assert(/^\d{4}-\d{2}-\d{2}$/.test(asOf)&&new Date(asOf+'T00:00:00Z').toISOString().slice(0,10)===asOf,'Invalid as-of date');
const known=new Set(catalog.places.map(p=>p.id));
assert.equal(known.size,catalog.places.length,'Duplicate place ID');
for(const id of Object.keys(visits.places))assert(known.has(id),'Orphan editorial record: '+id);
const categories={};
const totals={places:0,photos:0,navigable:0,mapPoints:0,editorialPlaces:0,editorialFacts:0,listedLinks:0,featurePlaces:0,currentFeaturePlaces:0};
const rows=[];
for(const p of catalog.places){
  const profile=placeType(p), edit=visits.places[p.id]??{}, facts=edit.facts??{};
  const structured=recordedFeatures(p,{asOf});
  const missing=profile.priorities.filter(key=>!facts[key]).map(key=>({key,label:fields[key]}));
  const sourceIds=[...new Set([...Object.values(facts).map(f=>f.source),...(edit.questions??[]).map(q=>q.source),edit.action?.source].filter(Boolean))].sort();
  for(const id of sourceIds)assert(Object.hasOwn(visits.sources,id),'Missing source '+id+' for '+p.id);
  const current=structured.filter(f=>f.state==='reported');
  const metrics={places:1,photos:Number(Boolean(p.cover)),navigable:Number(canNavigate(p)),mapPoints:Number(hasMapPoint(p)),editorialPlaces:Number(Object.keys(facts).length>0),editorialFacts:Object.keys(facts).length,listedLinks:Number(Boolean(p.official)),featurePlaces:Number(structured.length>0),currentFeaturePlaces:Number(current.length>0)};
  categories[p.category]??=Object.fromEntries(Object.keys(totals).map(k=>[k,0]));
  for(const [k,n] of Object.entries(metrics)){totals[k]+=n;categories[p.category][k]+=n;}
  const tasks=[];
  if(p.access==='verify'||p.access==='restricted')tasks.push('verify_access');
  if(p.access!=='restricted'&&!canNavigate(p))tasks.push('verify_entrance_or_approach');
  if(!Object.keys(facts).length)tasks.push('research_editorial_sources');
  if(!p.cover)tasks.push('obtain_documentary_photo');
  if(missing.length)tasks.push('review_profile_fields');
  if(structured.some(f=>f.state==='stale'))tasks.push('refresh_stale_features');
  rows.push({id:p.id,name:p.name,path:p.path,category:p.category,profile:resolvePlaceProfileKey(p),region:p.region,area:p.area,locality:p.locality,access:p.access,precision:p.precision,hasPhoto:Boolean(p.cover),navigable:canNavigate(p),listedLink:p.official||null,sourceIds,editorialFields:Object.keys(facts).sort(),missingEditorialFields:missing,featureStates:structured.map(f=>({key:f.key,state:f.state,checked:f.evidence.checked})),tasks});
}
assert.equal(rows.length,totals.places);
for(const key of Object.keys(totals))assert.equal(Object.values(categories).reduce((n,row)=>n+row[key],0),totals[key]);
const collator=new Intl.Collator('ru');
rows.sort((a,b)=>collator.compare(a.region,b.region)||collator.compare(a.area,b.area)||collator.compare(a.locality,b.locality)||a.id.localeCompare(b.id));
const report={schemaVersion:1,asOf,notes:['Missing editorial field means no structured editorial fact, not that the service is absent. Some fields may be inapplicable or described elsewhere.','Listed link is a nonempty catalog field, not proof of an official website.','Navigability is determined by the current application rules, not field verification.','No external sources were independently rechecked.'],sourceCount:Object.keys(visits.sources).length,totals,categories,places:rows};
if(arg('--out'))await writeFile(arg('--out'),JSON.stringify(report,null,2)+'\n');
else console.log(JSON.stringify(report,null,2));
