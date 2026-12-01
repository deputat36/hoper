export const kinds={"foundation":"Основание","construction":"Строительство и создание","opening":"Открытие и освящение","use":"Изменение назначения и статуса","reconstruction":"Реконструкция","life":"Жизнь и творчество"};
export function timelineRows(data,catalog,visits){
 if(data.schemaVersion!==1||!Array.isArray(data.events))throw Error('Timeline schema');
 const ids=new Set(),places=new Map(catalog.places.map(p=>[p.id,p]));
 return data.events.map(e=>{
  const place=places.get(e.placeId),fact=visits.places[e.placeId]?.facts?.[e.fact],source=visits.sources[fact?.source];
  if(!/^hist-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.id)||ids.has(e.id)||!e.title?.trim()||!Object.hasOwn(kinds,e.kind)||!place||!fact?.text?.trim()||!source?.url?.startsWith('https://')||!Number.isInteger(e.year)||e.year<1||e.year>2026||!['year','range','decade','day','month'].includes(e.precision))throw Error('Invalid timeline entry '+e.id);
  if(['range','decade'].includes(e.precision)){if(!Number.isInteger(e.endYear)||e.endYear<=e.year||e.endYear>2026||e.date||e.precision==='decade'&&(e.year%10!==0||e.endYear!==e.year+9))throw Error('Invalid timeline range '+e.id);}
  else if(e.endYear!==undefined)throw Error('Unexpected end year '+e.id);
  if(['day','month'].includes(e.precision)){const re=e.precision==='day'?/^\d{4}-\d{2}-\d{2}$/:/^\d{4}-\d{2}$/;const iso=e.precision==='day'?e.date:e.date+'-01';if(!re.test(e.date??'')||Number(e.date.slice(0,4))!==e.year||!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso)throw Error('Invalid timeline date '+e.id);}
  else if(e.date!==undefined)throw Error('Unexpected date '+e.id);
  if(!fact.text.includes(String(e.year))||e.precision==='range'&&!fact.text.includes(String(e.endYear)))throw Error('Timeline year missing from evidence '+e.id);
  ids.add(e.id);return {...e,place,evidence:fact,source,path:'/istoriya/#'+e.id};
 }).sort((a,b)=>a.year-b.year||(a.date??'').localeCompare(b.date??'','en')||a.id.localeCompare(b.id,'en'));
}
export function dateLabel(e){
 if(e.precision==='range')return e.year+'–'+e.endYear+' гг.';
 if(e.precision==='decade')return e.year+'-е годы';
 if(e.precision==='day'||e.precision==='month')return new Intl.DateTimeFormat('ru-RU',{year:'numeric',month:'long',...(e.precision==='day'?{day:'numeric'}:{}),timeZone:'UTC'}).format(new Date(e.precision==='month'?e.date+'-01':e.date));
 return e.year+' г.';
}
export function timelineSearchRows(rows){return rows.map(e=>({id:e.id,kind:'history',name:e.title,path:e.path,context:dateLabel(e)+' · '+e.place.locality+' · '+e.place.region,summary:e.evidence.text,keywords:['история хронология краеведение',kinds[e.kind],e.year,e.endYear??'',e.place.name,e.place.area,e.place.region].join(' ')}));}
