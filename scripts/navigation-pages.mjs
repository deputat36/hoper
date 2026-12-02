import {pointKinds} from './navigation-core.mjs';
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

export function patchNavigationPoints(page,id,rows){
 const marker=/<!-- navigation-points:start -->[\s\S]*?<!-- navigation-points:end -->\n?/;
 const own=rows.filter(p=>p.placeIds.includes(id)),link='<a href="#navigation-points-h">Ориентиры и подъезд</a>';
 // The base card generator owns the rest of the section navigation.
 page=page.replace(link,"");
 if(!own.length)return page.replace(marker,"");
 const body='<section class="guide-section" aria-labelledby="navigation-points-h"><h2 id="navigation-points-h">Ориентиры и подъезд</h2><p>Ориентиры отличаются от метки объекта на общей карте. Они не добавляются автоматически в дорожный маршрут; подтвердите вход, подъезд и условия доступа перед поездкой.</p><ul class="guide-list">'+own.map(p=>'<li class="guide-list-item" id="'+esc(p.id)+'"><div><p class="guide-list-location">'+esc(pointKinds[p.kind])+' · '+esc(p.access==="restricted"?"Особые правила доступа":"Условия уточняются")+'</p><h3>'+esc(p.name)+'</h3><p>'+esc(p.coordinateLabel)+'</p><p>'+esc(p.note)+'</p>'+(p.coordinates.type==="published_dms"?'':'<p>'+esc(p.evidenceText)+'</p>')+(p.addressUrl?'<p><a href="'+esc(p.addressUrl)+'" target="_blank" rel="noopener noreferrer">Найти адрес визит-центра на карте</a></p>':'')+'<p><small><a href="'+esc(p.source.url)+'" target="_blank" rel="noopener noreferrer">'+esc(p.source.label)+'</a>'+(p.source.checked?' · сверено '+esc(p.source.checked):'')+'</small></p></div></li>').join("")+'</ul></section>';
 const block="<!-- navigation-points:start -->\n"+body+"\n<!-- navigation-points:end -->\n";
 if(marker.test(page))page=page.replace(marker,()=>block);
 else{if(!page.includes("<!-- journey-suggestions:start -->"))throw Error("Missing navigation insertion "+id);page=page.replace("<!-- journey-suggestions:start -->",()=>block+"<!-- journey-suggestions:start -->");}
 const nav=/<nav class="place-sections"[^>]*>[\s\S]*?<\/nav>/;
 if(!nav.test(page))throw Error("Missing place navigation "+id);
 return page.replace(nav,s=>s.replace("</nav>",()=>link+"</nav>"));
}

export function serializeNavigationIndex(rows){
 const index=new Map();
 for(const point of rows){
  for(const id of point.placeIds){
   if(!index.has(id))index.set(id,[]);
   index.get(id).push({id:point.id,name:point.name,kind:pointKinds[point.kind]});
  }
 }
 const ordered=Object.fromEntries([...index.entries()].sort(([a],[b])=>a.localeCompare(b)));
 return "// Generated public navigation references. No routing coordinates.\nexport default "+JSON.stringify(Object.keys(ordered))+";\nexport const navigationReferences = "+JSON.stringify(ordered)+";\n";
}
