import {kinds,dateLabel} from './timeline-core.mjs';
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
export function renderTimeline(page,rows){
 const groups=new Map();for(const e of rows){const century=Math.ceil(e.year/100);if(!groups.has(century))groups.set(century,[]);groups.get(century).push(e);}
 const block='<p>Записей: '+rows.length+' · Мест: '+new Set(rows.map(e=>e.placeId)).size+'</p><div class="guide-actions">'+[...groups.keys()].map(c=>'<a class="button outline" href="#century-'+c+'">'+c+' век</a>').join('')+'</div>'+[...groups].map(([c,events])=>'<section class="guide-section" id="century-'+c+'"><h2>'+c+' век</h2><ul class="guide-list">'+events.map(e=>'<li class="guide-list-item" id="'+esc(e.id)+'"><div><p class="guide-list-location">'+esc(dateLabel(e))+' · '+esc(kinds[e.kind])+'</p><h3>'+esc(e.title)+'</h3><p><a href="'+esc(e.place.path)+'">'+esc(e.place.name)+'</a> · '+esc(e.place.locality)+' · '+esc(e.place.region)+'</p><p>'+esc(e.evidence.text)+'</p><small><a href="'+esc(e.source.url)+'" target="_blank" rel="noopener noreferrer">'+esc(e.source.label)+'</a> · Сверено '+esc(e.source.checked)+'</small></div></li>').join('')+'</ul></section>').join('');
 const marker=/<!-- timeline:start -->[\s\S]*?<!-- timeline:end -->/;
 if(!marker.test(page))throw Error('Missing timeline marker');
 return page.replace(marker,()=> '<!-- timeline:start -->\n'+block+'\n<!-- timeline:end -->');
}
export function patchPlaceTimeline(page,id,rows){
 const clean=page.replace(/<!-- place-timeline:start -->[\s\S]*?<!-- place-timeline:end -->/,'');
 const events=rows.filter(e=>e.placeId===id);if(!events.length)return clean;
 const anchor=clean.includes('<!-- place-people:start -->')?'<!-- place-people:start -->':'<section class="guide-section" aria-labelledby="sources-h">';
 if(!clean.includes(anchor))throw Error('Missing timeline anchor '+id);
 const block='<section class="guide-section" aria-labelledby="place-timeline-h"><h2 id="place-timeline-h">История места по годам</h2><ul class="guide-list">'+events.map(e=>'<li class="guide-list-item"><div><p class="guide-list-location">'+esc(dateLabel(e))+'</p><h3><a href="'+esc(e.path)+'">'+esc(e.title)+'</a></h3></div></li>').join('')+'</ul><p><a href="/istoriya/">Вся историческая хронология</a></p></section>';
 return clean.replace(anchor,()=> '<!-- place-timeline:start -->'+block+'<!-- place-timeline:end -->'+anchor);
}
