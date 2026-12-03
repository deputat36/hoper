// Read-only photo file inventory. Unreferenced by cover does NOT mean unused elsewhere.
// Usage: node scripts/audit-photo-files.mjs
// No downloads, writes, deletes, or automatic publishing.
import { readFile, readdir } from 'node:fs/promises';

function auditPhotoFiles(catalog, names) {
  const files = new Set(names.filter(name => name.endsWith('.webp')));
  const refs = new Map(), invalid = [];
  let covered = 0;
  for (const p of catalog.places) {
    if (!p.cover) continue;
    covered++;
    for (const field of ['src', 'thumb']) {
      const match = /^\/media\/photos\/([^/]+\.webp)$/.exec(p.cover[field] || '');
      if (!match) { invalid.push({placeId:p.id,field}); continue; }
      const name = match[1];
      if (!refs.has(name)) refs.set(name, []);
      refs.get(name).push(p.id);
    }
  }
  const pairs = new Map();
  for (const name of files) {
    const stem = name.replace(/(?:-thumb)?\.webp$/, '');
    if (!pairs.has(stem)) pairs.set(stem, {asset:stem,full:null,thumb:null});
    pairs.get(stem)[name.endsWith('-thumb.webp')?'thumb':'full'] = name;
  }
  const rows = [...pairs.values()].sort((a,b)=>a.asset.localeCompare(b.asset,'en')).map(p=>({...p,coverPlaceIds:[...new Set([...(refs.get(p.full)||[]),...(refs.get(p.thumb)||[])])].sort()}));
  return {
    places:catalog.places.length,coveredPlaces:covered,
    webpFiles:files.size,uniqueCoverFiles:refs.size,photoAssets:rows.length,
    completePairs:rows.filter(p=>p.full&&p.thumb).length,
    missingCoverFiles:[...refs].filter(([name])=>!files.has(name)).map(([file,placeIds])=>({file,placeIds})),
    invalidCoverReferences:invalid,
    incompletePairs:rows.filter(p=>!p.full||!p.thumb),
    withoutCoverReference:rows.filter(p=>!p.coverPlaceIds.length),
    partiallyReferencedPairs:rows.filter(p=>p.full&&p.thumb&&refs.has(p.full)!==refs.has(p.thumb))
  };
}

const raw = await readFile(new URL('../data/catalog.js', import.meta.url), 'utf8');
const catalog = JSON.parse(raw.trim().replace(/^export default\s*/, '').replace(/;\s*$/, ''));
const names = await readdir(new URL('../media/photos/', import.meta.url));
const report = auditPhotoFiles(catalog, names);
console.log(JSON.stringify(report, null, 2));
// Unreferenced complete pairs are informational; broken file pairs or cover references are errors.
if (report.missingCoverFiles.length || report.invalidCoverReferences.length || report.incompletePairs.length || report.partiallyReferencedPairs.length) process.exitCode = 1;
