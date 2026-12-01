import {relationNames} from './history-core.mjs';
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
export function renderHistoryDirectory(page,rows){
 const block='<p>Исторических личностей: '+rows.length+'</p><div class="guide-actions">'+rows.map(p=>'<a class="button outline" href="#'+esc(p.id)+'">'+esc(p.name)+'</a>').join('')+'</div>'+rows.map(p=>'<section class="guide-section" id="'+esc(p.id)+'"><h2>'+esc(p.name)+'</h2><p class="guide-kicker">'+esc(p.role)+'</p><p>'+esc(p.summary)+'</p><h3>Связанные места</h3><ul class="guide-list">'+p.links.map(l=>'<li class="guide-list-item"><div><p class="guide-list-location">'+esc(relationNames[l.kind])+' · '+esc(l.place.locality)+' · '+esc(l.place.region)+'</p><h4><a href="'+esc(l.place.path)+'">'+esc(l.place.name)+'</a></h4><p>'+esc(l.evidence.text)+'</p><small><a href="'+esc(l.source.url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.source.label)+'</a> · Сверено '+esc(l.source.checked)+'</small></div></li>').join('')+'</ul></section>').join('');
 const marker=/<!-- historical-people:start -->[\s\S]*?<!-- historical-people:end -->/;
 if(!marker.test(page))throw Error('Missing historical people marker');
 return page.replace(marker,()=> '<!-- historical-people:start -->\n'+block+'\n<!-- historical-people:end -->');
}
export function patchHistoricalPeople(page,id,rows){
 const clean=page.replace(/<!-- place-people:start -->[\s\S]*?<!-- place-people:end -->/,'');
 const people=rows.filter(p=>p.links.some(l=>l.placeId===id));
 if(!people.length)return clean;
 const anchor='<section class="guide-section" aria-labelledby="sources-h">';
 if(!clean.includes(anchor))throw Error('Missing source anchor '+id);
 const block='<section class="guide-section" aria-labelledby="place-people-h"><h2 id="place-people-h">Исторические личности</h2><ul class="guide-list">'+people.map(p=>'<li class="guide-list-item"><div><h3><a href="'+esc(p.path)+'">'+esc(p.name)+'</a></h3><p>'+esc(p.role)+' · '+esc(p.links.filter(l=>l.placeId===id).map(l=>relationNames[l.kind]).join(' · '))+'</p></div></li>').join('')+'</ul><p><a href="/lyudi/">Все исторические личности</a></p></section>';
 return clean.replace(anchor,()=> '<!-- place-people:start -->'+block+'<!-- place-people:end -->'+anchor);
}
