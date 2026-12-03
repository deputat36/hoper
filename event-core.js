// Structured event series and occurrences; no live ticket availability claims.
function validId(id){return typeof id==="string"&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);}
function validDate(v){return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
function validTime(v){return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d[+-](?:0\d|1[0-4]):[0-5]\d$/.test(v)&&validDate(v.slice(0,10))&&Number.isFinite(Date.parse(v));}
function validSource(s){try{const u=new URL(s.url);return u.protocol==="https:"&&!u.username&&!u.password&&typeof s.label==="string"&&Boolean(s.label.trim())&&(s.checked===null||validDate(s.checked));}catch{return false;}}
export function validateEvents(data,catalog){
 if(data.schemaVersion!==1||!data.events||!Array.isArray(data.occurrences))throw Error("Invalid event catalogue");
 const places=new Set(catalog.places.map(p=>p.id)),ids=new Set(),slots=new Set(),used=new Set();
 for(const [id,e] of Object.entries(data.events))if(!validId(id)||typeof e.title!=="string"||!e.title.trim()||typeof e.kind!=="string"||!e.kind.trim()||!(e.minimumAge===null||[0,6,12,16,18].includes(e.minimumAge)))throw Error("Invalid event "+id);
 for(const s of data.occurrences){
  if(!validId(s.id)||ids.has(s.id)||!Object.hasOwn(data.events,s.eventId)||!places.has(s.venueId)||!validTime(s.start)||!(s.end===null||(validTime(s.end)&&Date.parse(s.end)>Date.parse(s.start)))||!["scheduled","cancelled","postponed"].includes(s.status)||!validSource(s.source))throw Error("Invalid occurrence "+s.id);
  const slot=JSON.stringify([s.eventId,s.venueId,Date.parse(s.start)]);
  if(slots.has(slot))throw Error("Duplicate occurrence "+s.id);
  ids.add(s.id);slots.add(slot);used.add(s.eventId);
 }
 for(const id of Object.keys(data.events))if(!used.has(id))throw Error("Event without occurrences "+id);
 return ids.size;
}
export function eventRows(data,catalog,venueId=null){const places=new Map(catalog.places.map(p=>[p.id,p]));return data.occurrences.filter(s=>venueId===null||s.venueId===venueId).map(s=>({...s,event:data.events[s.eventId],venue:places.get(s.venueId)})).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)||a.id.localeCompare(b.id));}
export function isUpcoming(s,now=Date.now()){return s.status==="scheduled"&&Date.parse(s.end??s.start)>now;}
export function occursOnLocalDate(session,date){
 if(!validDate(date)||!validTime(session.start))return false;
 const dayStart=Date.parse(date+'T00:00:00'+session.start.slice(-6));
 const start=Date.parse(session.start);
 const end=session.end===null?start+1:Date.parse(session.end);
 return start<dayStart+86400000&&end>dayStart;
}
export function eventDateLabel(start){const months=["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];return Number(start.slice(8,10))+" "+months[Number(start.slice(5,7))-1]+" "+start.slice(0,4)+", "+start.slice(11,16);}
