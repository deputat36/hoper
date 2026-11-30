// Public map links contain only a bounded view and optional public place ID.
const categories=new Set(['all','nature','museums','history','culture','leisure','stay']);
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,99}$/.test(id);
const valid=(x,y,z)=>[x,y,z].every(Number.isFinite)&&Math.abs(x)<=170&&Math.abs(y)<=170&&z>=0.65&&z<=48;
export function encodeMapView(s) {
  if(!s||!valid(s.x,s.y,s.zoom)||typeof s.showBasemap!=='boolean') return '';
  const category=categories.has(s.mapCategory)?s.mapCategory:'all';
  return ['1',s.x.toFixed(5),s.y.toFixed(5),s.zoom.toFixed(5),s.showBasemap?'roads':'scheme',category,validId(s.activePlace)?s.activePlace:''].join(',');
}
export function decodeMapView(raw) {
  if(typeof raw!=='string'||raw.length>200) return null;
  const parts=raw.split(',');
  if(parts.length!==7||parts[0]!=='1') return null;
  const [,a,b,c,layer,category,id]=parts;
  if(![a,b,c].every(v=>/^-?\d+(?:\.\d{1,5})?$/.test(v))) return null;
  const [x,y,zoom]=[a,b,c].map(Number);
  if(!valid(x,y,zoom)||!['roads','scheme'].includes(layer)||!categories.has(category)||(id&&!validId(id))) return null;
  return {version:1,x,y,zoom,showBasemap:layer==='roads',mapCategory:category,selected:id||null,activePlace:id||null,selectionIds:id?[id]:[]};
}
