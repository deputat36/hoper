// A trail has one canonical place record and a route-discovery role. Never create a duplicate route or invent track geometry.
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const access={
  restricted:'Особые правила доступа', booking:'По предварительной записи',
  schedule:'Уточните расписание', verify:'Посещение уточняется', outdoor:'Осмотр на открытом воздухе'
};

export function trailEntries(catalog, resolveProfile){return catalog.places.filter(p=>resolveProfile(p)==='trail');}
export function renderTrailSection(trails){
  if(!trails.length)return '';
  const cards=trails.map(p=>`<article class="route-card trail-card" data-trail-id="${escapeHtml(p.id)}"><div class="route-label">${escapeHtml([...new Set([p.locality,p.region])].join(' · '))}</div><h3><a href="${escapeHtml(p.path)}">${escapeHtml(p.name)}</a></h3><p>${escapeHtml(p.intro)}</p><p class="route-meta${['restricted','verify'].includes(p.access)?' caution':''}">${escapeHtml(access[p.access]??'Условия уточняются')}</p><p>${escapeHtml(p.visit)}</p></article>`).join('\n');
  return `<section class="guide-section" aria-labelledby="route-trails-h"><h2 id="route-trails-h">Экотропы, веломаршруты и сплавы</h2><p>Самостоятельные природные маршруты и экскурсионные программы. Их карточки остаются в каталоге мест: здесь собраны ссылки, а не дубликаты. Проверяйте сезон, разрешения, доступ и точку старта.</p><div class="routes-grid">\n${cards}\n</div></section>`;
}
export function patchTrailSection(page,trails){
  const block='<!-- route-trails:start -->\n'+renderTrailSection(trails)+'\n<!-- route-trails:end -->';
  const marker=/<!-- route-trails:start -->[\s\S]*?<!-- route-trails:end -->/;
  if(marker.test(page))return page.replace(marker,()=>block);
  if(!page.includes('<!-- route-cards:end -->'))throw Error('Missing route directory insertion point');
  return page.replace('<!-- route-cards:end -->',()=> '<!-- route-cards:end -->\n'+block);
}

export function patchRouteStopAccess(page, stops) {
  const section=/<section class="guide-section" aria-labelledby="stops-h">[\s\S]*?<\/section>/;
  const byPath=new Map(stops.map(place=>[place.path,place]));
  const generated=/ <span class="position-tag caution" data-route-stop-access>[^<]+<\/span>/g;
  // Preserve custom notes. Add conditions only when the existing tag describes navigation alone.
  const navigationTag=/<span class="position-tag (?:ready|caution)">(?:Точка для навигатора|Ориентир по населённому пункту)[^<]*<\/span>/;
  if (!section.test(page)) throw Error('Missing route stops section');
  return page.replace(section,block=>block.replace(/<li class="guide-list-item"[\s\S]*?<\/li>/g,item=>{
    const clean=item.replace(generated,'');
    const path=clean.match(/<h3><a href="([^"]+)"/)?.[1];
    const place=byPath.get(path);
    if (!place || place.access==='outdoor') return clean;
    return clean.replace(navigationTag,tag=>tag+
      ' <span class="position-tag caution" data-route-stop-access>'+escapeHtml(access[place.access])+'</span>');
  }));
}
