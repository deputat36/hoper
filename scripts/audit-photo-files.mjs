// Read-only photo inventory. Unreferenced by cover does not mean unused elsewhere.
// Usage: node scripts/audit-photo-files.mjs
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import catalog from '../data/catalog.js';

const photoDir=new URL('../media/photos/',import.meta.url);
export function auditPhotoFiles(catalog,names) {
  const files=new Set(names.filter(name=>name.endsWith('.webp')));
  const refs=new Map(),invalid=[],mismatched=[];
  let covered=0;
  for(const p of catalog.places){
    if(!p.cover)continue;
    covered++;
    for(const field of ['src','thumb']){
      const match=/^\/media\/photos\/([^/]+\.webp)$/.exec(p.cover[field]||'');
      if(!match){invalid.push({placeId:p.id,field});continue;}
      const name=match[1];
      const expected=p.cover.asset+(field==='thumb'?'-thumb':'')+'.webp';
      if(name!==expected)mismatched.push({placeId:p.id,field,file:name,expected});
      if(!refs.has(name))refs.set(name,[]);
      refs.get(name).push(p.id);
    }
  }
  const pairs=new Map();
  for(const name of files){
    const stem=name.replace(/(?:-thumb)?\.webp$/,'');
    if(!pairs.has(stem))pairs.set(stem,{asset:stem,full:null,thumb:null});
    pairs.get(stem)[name.endsWith('-thumb.webp')?'thumb':'full']=name;
  }
  const rows=[...pairs.values()].sort((a,b)=>a.asset.localeCompare(b.asset,'en')).map(p=>({...p,coverPlaceIds:[...new Set([...(refs.get(p.full)||[]),...(refs.get(p.thumb)||[])])].sort()}));
  return {places:catalog.places.length,coveredPlaces:covered,
    webpFiles:files.size,uniqueCoverFiles:refs.size,photoAssets:rows.length,
    completePairs:rows.filter(p=>p.full&&p.thumb).length,
    missingCoverFiles:[...refs].filter(([name])=>!files.has(name)).map(([file,placeIds])=>({file,placeIds})),
    invalidCoverReferences:invalid,mismatchedCoverPairs:mismatched,
    incompletePairs:rows.filter(p=>!p.full||!p.thumb),
    withoutCoverReference:rows.filter(p=>!p.coverPlaceIds.length),
    partiallyReferencedPairs:rows.filter(p=>p.full&&p.thumb&&refs.has(p.full)!==refs.has(p.thumb))};
}

export function validWebpContainer(bytes){
  if(bytes.length<20||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||bytes.readUInt32LE(4)+8!==bytes.length)return false;
  let offset=12,hasImage=false;
  while(offset<bytes.length){
    if(offset+8>bytes.length)return false;
    const type=bytes.toString('ascii',offset,offset+4),size=bytes.readUInt32LE(offset+4);
    if(type==='VP8 '||type==='VP8L'||type==='ANMF')hasImage=true;
    offset+=8+size+(size%2);
    if(offset>bytes.length)return false;
  }
  return offset===bytes.length&&hasImage;
}

export async function inspectPhotoFiles(dir=photoDir,source=catalog){
  const names=(await readdir(dir,{withFileTypes:true})).filter(entry=>entry.isFile()).map(entry=>entry.name);
  const report=auditPhotoFiles(source,names),invalidWebpContainers=[],byHash=new Map();
  for(const name of names.filter(n=>n.endsWith('.webp')).sort()){
    const bytes=await readFile(new URL(encodeURIComponent(name),dir));
    if(!validWebpContainer(bytes))invalidWebpContainers.push(name);
    const hash=createHash('sha256').update(bytes).digest('hex');
    if(!byHash.has(hash))byHash.set(hash,[]);
    byHash.get(hash).push(name);
  }
  return {...report,invalidWebpContainers,identicalFiles:[...byHash.entries()].filter(([,files])=>files.length>1).map(([sha256,files])=>({sha256,files}))};
}

export function inventoryErrors(report){
  return ['missingCoverFiles','invalidCoverReferences','mismatchedCoverPairs','incompletePairs','partiallyReferencedPairs','invalidWebpContainers'].filter(key=>report[key]?.length);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const report=await inspectPhotoFiles();
  console.log(JSON.stringify(report,null,2));
  if(inventoryErrors(report).length)process.exitCode=1;
}
