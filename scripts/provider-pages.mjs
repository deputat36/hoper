import {serviceKinds} from './provider-core.mjs';
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

function sourceLink(source){return '<a href="'+esc(source.url)+'" target="_blank" rel="noopener noreferrer">'+esc(source.label)+'</a>'+(source.checked?' · сверено '+esc(source.checked):'');}

function actionLink(action){
 if(!action)return "";
 return '<p><a class="button outline" href="'+esc(action.evidence.url)+'" target="_blank" rel="noopener noreferrer">'+esc(action.label)+'</a>'+(action.evidence.checked?' <small>Источник сверялся '+esc(action.evidence.checked)+'</small>':'')+'</p>';
}

export function renderProviderDirectory(page,rows){
 const block='<section class="guide-section" aria-labelledby="operators-h"><h2 id="operators-h">Организации и площадки</h2><div class="routes-grid">'+rows.organizations.map(o=>'<article class="route-card" id="'+esc(o.id)+'"><h3>'+esc(o.place.name)+'</h3><p>'+esc(o.place.locality+' · '+o.place.region)+'</p><p><a href="'+esc(o.place.path)+'">Карточка места и контакты</a></p><p>'+sourceLink(o.evidence)+'</p><ul>'+rows.services.filter(s=>s.providerId===o.id).map(s=>'<li><a href="#'+esc(s.id)+'">'+esc(s.name)+'</a></li>').join("")+'</ul></article>').join("")+'</div></section>'+Object.entries(serviceKinds).map(([kind,label])=>{
  const entries=rows.services.filter(s=>s.kind===kind);
  return entries.length?'<section class="guide-section" aria-labelledby="services-'+kind+'"><h2 id="services-'+kind+'">'+esc(label)+'</h2><div class="routes-grid">'+entries.map(s=>'<article class="route-card" id="'+esc(s.id)+'"><h3>'+esc(s.name)+'</h3><p><a href="#'+esc(s.providerId)+'">'+esc(s.provider.place.name)+'</a></p><p><a href="'+esc(s.place.path)+'">'+esc(s.place.name)+'</a> · '+esc(s.place.locality)+'</p><ul>'+s.facts.map(f=>'<li>'+esc(f.text)+' <small>('+sourceLink(f.evidence)+')</small></li>').join("")+'</ul>'+actionLink(s.action)+'<p><a href="'+esc(s.place.path)+'">Условия, источники и контакты в карточке</a></p></article>').join("")+'</div></section>':"";
 }).join("");
 const marker=/<!-- provider-directory:start -->[\s\S]*?<!-- provider-directory:end -->/;
 if(!marker.test(page))throw Error("Missing provider directory marker");
 return page.replace(marker,()=> '<!-- provider-directory:start -->\n'+block+'\n<!-- provider-directory:end -->');
}

export function patchPlaceServices(page,id,rows){
 const marker=/<!-- place-services:start -->[\s\S]*?<!-- place-services:end -->\n?/;
 const owned=rows.organizations.filter(o=>o.placeId===id);
 const direct=rows.services.filter(s=>s.placeId===id||owned.some(o=>o.id===s.providerId));
 const orgs=[...new Map([...owned,...direct.map(s=>s.provider)].map(o=>[o.id,o])).values()];
 if(!orgs.length&&!direct.length)return page.replace(marker,"");
 const body='<section class="guide-section" aria-labelledby="place-services-h"><h2 id="place-services-h">Услуги и организаторы</h2><p>'+orgs.map(o=>'<a href="/uslugi/#'+esc(o.id)+'">'+esc(o.place.name)+'</a>').join(" · ")+'</p><ul>'+direct.map(s=>'<li><a href="/uslugi/#'+esc(s.id)+'">'+esc(s.name)+'</a> · '+esc(serviceKinds[s.kind])+'</li>').join("")+'</ul><p>Уточните запись, доступность и стоимость перед поездкой. <a href="/uslugi/">Все услуги и активности</a>.</p></section>';
 const block="<!-- place-services:start -->\n"+body+"\n<!-- place-services:end -->\n";
 if(marker.test(page))return page.replace(marker,()=>block);
 if(!page.includes("<!-- journey-suggestions:start -->"))throw Error("Missing place service insertion "+id);
 return page.replace("<!-- journey-suggestions:start -->",()=>block+"<!-- journey-suggestions:start -->");
}
