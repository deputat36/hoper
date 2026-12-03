import {eventDateLabel} from '../event-core.js';
function escape(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function statusLabel(s){return s.status==="cancelled"?"Отменено":s.status==="postponed"?"Перенесено, новую дату уточняйте":"";}
function details(s){return s.event.kind+(s.event.minimumAge===null?"":" · "+s.event.minimumAge+"+");}
function dataAttrs(s){return `data-event-status="${escape(s.status)}" data-event-start="${escape(s.start)}"${s.end===null?"":` data-event-end="${escape(s.end)}"`}`;}
function renderOccurrence(s){return `<li id="${escape(s.id)}" class="guide-list-item" style="--tone:var(--culture)" ${dataAttrs(s)} data-event-venue="${escape(s.venueId)}" data-event-scope="${escape(eventScope(s.venue))}" data-event-kind="${escape(s.event.kind)}">
<span class="guide-list-icon"><svg class="icon" aria-hidden="true"><use href="#i-culture"/></svg></span><div>
<time class="guide-list-location" datetime="${escape(s.start)}">${escape(eventDateLabel(s.start))}</time>
<h3>${escape(s.event.title)}</h3><p>${escape(details(s))}</p>${statusLabel(s)?`<p>${escape(statusLabel(s))}</p>`:""}
<p><a href="${escape(s.venue.path)}">${escape(s.venue.name)}</a>${s.venue.address?" · "+escape(s.venue.address):""}</p>
<p><a href="${escape(s.source.url)}" target="_blank" rel="noopener noreferrer">${escape(s.source.label)}</a>${s.source.checked?" · Сверено "+escape(s.source.checked):""}</p>
</div></li>`;}
function renderVenueEvents(rows){if(!rows.length)return "";return `<section class="guide-section" aria-labelledby="place-events-h" data-event-preview><h2 id="place-events-h">События на площадке</h2><p>Даты из опубликованной афиши. Перед визитом уточните время, изменения и наличие билетов у организатора.</p><p data-event-empty hidden>Новых дат пока нет.</p><ul class="guide-list">${rows.map(s=>`<li class="guide-list-item" ${dataAttrs(s)}><div><time class="guide-list-location" datetime="${escape(s.start)}">${escape(eventDateLabel(s.start))}</time><h3><a href="/afisha/#${escape(s.id)}">${escape(s.event.title)}</a></h3><p>${escape(details(s))}${statusLabel(s)?" · "+escape(statusLabel(s)):""}</p></div></li>`).join("\n")}</ul><p><a href="/afisha/?venue=${escape(rows[0].venueId)}#afisha-calendar">Вся афиша площадки</a></p></section>`;}
export function patchVenueEvents(page,rows){
 const marker=/<!-- place-events:start -->[\s\S]*?<!-- place-events:end -->\n?/;
 const script='<script type="module" src="/events.js?v=event-core-3"></script>';
 if(!rows.length)return page.replace(marker,"").replace(script+"\n","").replace(script,"");
 const block="<!-- place-events:start -->\n"+renderVenueEvents(rows)+"\n<!-- place-events:end -->\n";
 if(marker.test(page))page=page.replace(marker,()=>block);else{if(!page.includes("<!-- journey-suggestions:start -->"))throw Error("Missing place events insertion point");page=page.replace("<!-- journey-suggestions:start -->",()=>block+"<!-- journey-suggestions:start -->");}
 if(!page.includes(script))page=page.replace("</head>",()=>script+"\n</head>");
 return page;
}
export function patchCalendar(page,rows){
 const venues=[...new Map(rows.map(s=>[s.venueId,s.venue])).values()];
 const canonical=page.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
 if(!canonical)throw Error("Missing calendar canonical");
 const origin=canonical.replace(/\/afisha\/$/,"");
 const schema={"@context":"https://schema.org","@graph":rows.map(s=>({"@type":"Event",name:s.event.title,startDate:s.start,...(s.end?{endDate:s.end}:{}),url:canonical+"#"+s.id,...(s.status==="cancelled"?{eventStatus:"https://schema.org/EventCancelled"}:s.status==="postponed"?{eventStatus:"https://schema.org/EventPostponed"}:{}),location:{"@type":"Place",name:s.venue.name,url:origin+s.venue.path,address:{"@type":"PostalAddress",...(s.venue.address?{streetAddress:s.venue.address}:{}),addressLocality:s.venue.locality,addressRegion:s.venue.region,addressCountry:"RU"}}}))};
 const replacements=[
  [/<ul id="afisha-upcoming" class="guide-list">[\s\S]*?<\/ul>/,'<ul id="afisha-upcoming" class="guide-list">'+rows.map(renderOccurrence).join("")+'</ul>'],
  [/(<section class="guide-section" aria-labelledby="afisha-venues"><h2 id="afisha-venues">Площадки<\/h2>)<ul>[\s\S]*?<\/ul>/,'$1<ul>'+venues.map(v=>`<li id="venue-${escape(v.id)}"><a href="${escape(v.path)}">${escape(v.name)}</a></li>`).join("")+'</ul>'],
  [/<script type="application\/ld\+json">[\s\S]*?<\/script>/,'<script type="application/ld+json">'+JSON.stringify(schema).replaceAll("<","\\u003c")+'</script>']
 ];
 for(const [pattern,replacement] of replacements){if(!pattern.test(page))throw Error("Missing calendar region");page=page.replace(pattern,(match,prefix)=>replacement.startsWith("$1")?prefix+replacement.slice(2):replacement);}
 return patchEventFilters(page,rows);
}

export function eventScope(v){return JSON.stringify([v.region,v.area,v.locality]);}

export function localityEventRows(rows,scope){return rows.filter(s=>eventScope(s.venue)===eventScope(scope));}

export function renderLocalityEvents(rows){
 if(!rows.length)return "";
 const scope=eventScope(rows[0].venue);
 return `<section class="guide-section" aria-labelledby="locality-events-h" data-event-preview><h2 id="locality-events-h">События в этом населённом пункте</h2><p>Даты из опубликованной афиши. Перед визитом уточните время, изменения и наличие билетов.</p><p data-event-empty hidden>Новых дат пока нет.</p><ul class="guide-list">${rows.map(s=>`<li class="guide-list-item" ${dataAttrs(s)}><div><time class="guide-list-location" datetime="${escape(s.start)}">${escape(eventDateLabel(s.start))}</time><h3><a href="/afisha/#${escape(s.id)}">${escape(s.event.title)}</a></h3><p>${escape(details(s))} · <a href="${escape(s.venue.path)}">${escape(s.venue.name)}</a>${statusLabel(s)?" · "+escape(statusLabel(s)):""}</p></div></li>`).join("\n")}</ul><p><a href="/afisha/?scope=${escape(encodeURIComponent(scope))}#afisha-calendar">Вся афиша этого населённого пункта</a></p></section>`;
}

function renderEventFilters(rows){
 const scopes=[...new Map(rows.map(s=>[eventScope(s.venue),[s.venue.locality,s.venue.area,s.venue.region].join(" · ")])).entries()].sort((a,b)=>a[1].localeCompare(b[1],"ru"));
 const venues=[...new Map(rows.map(s=>[s.venueId,s.venue.name])).entries()].sort((a,b)=>a[1].localeCompare(b[1],"ru"));
 const kinds=[...new Set(rows.map(s=>s.event.kind))].sort((a,b)=>a.localeCompare(b,"ru")).map(k=>[k,k]);
 const select=(name,label,opts)=>`<label for="event-filter-${name}">${label} <select id="event-filter-${name}" name="${name}"><option value="">Все</option>${opts.map(([id,text])=>`<option value="${escape(id)}">${escape(text)}</option>`).join("")}</select></label>`;
 return rows.length?`<form id="event-filters" class="video-filters" hidden><label for="event-filter-date">Дата <input id="event-filter-date" name="date" type="date"></label>${select("scope","Населённый пункт",scopes)}${select("venue","Площадка",venues)}${select("kind","Формат",kinds)}<button type="reset" class="button outline">Сбросить</button></form><p id="event-filter-count" role="status" hidden></p>`:"";
}

export function patchEventFilters(page,rows){
 const marker=/<!-- event-filters:start -->[\s\S]*?<!-- event-filters:end -->\n?/;
 const block="<!-- event-filters:start -->\n"+renderEventFilters(rows)+"\n<!-- event-filters:end -->\n";
 if(marker.test(page))return page.replace(marker,()=>block);
 const anchor='<p id="afisha-empty"';
 if(!page.includes(anchor))throw Error("Missing calendar filter insertion point");
 return page.replace(anchor,()=>block+anchor);
}
