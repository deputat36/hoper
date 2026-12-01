import catalog from '../data/catalog.js';
import sources from '../data/place-sources.js';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export function auditCatalog(catalog,visits,sources){
 const stats={total:0,photos:0,structured:0,sourceLinks:0,placePrecision:0,localityPrecision:0,unknownPrecision:0,navigable:0};
 const regions={},categories={},queue=[];
 const empty=()=>Object.fromEntries(Object.keys(stats).map(k=>[k,0]));
 for(const p of catalog.places){
  const flags={total:1,photos:Number(Boolean(p.cover)),structured:Number(Object.keys(visits.places[p.id]?.facts??{}).length>0),sourceLinks:Number(Boolean(sources[p.id]?.length)),placePrecision:Number(p.precision==='place'),localityPrecision:Number(p.precision==='locality'),unknownPrecision:Number(p.precision==='unknown'),navigable:Number(p.nav===true)};
  for(const acc of [stats,regions[p.region]??=empty(),categories[p.category]??=empty()])for(const k of Object.keys(flags))acc[k]+=flags[k];
  const missing=[];if(!flags.photos)missing.push('photo');if(!flags.structured)missing.push('structured_facts');if(!flags.placePrecision)missing.push('precise_location');if(!flags.sourceLinks)missing.push('source_links');
  if(missing.length)queue.push({id:p.id,name:p.name,region:p.region,category:p.category,access:p.access,precision:p.precision,missing});
 }
 return {stats,regions,categories,queue:queue.sort((a,b)=>b.missing.length-a.missing.length||a.id.localeCompare(b.id,'en'))};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const visits=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
 console.log(JSON.stringify(auditCatalog(catalog,visits,sources),null,2));
}
