// A trail has one canonical place record and a route-discovery role. Never create a duplicate route or invent track geometry.
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
export function trailEntries(catalog, resolveProfile){return catalog.places.filter(p=>resolveProfile(p)==='trail');}
export function renderTrailSection(trails){
  if(!trails.length)return '';
  const access={restricted:'Особые правила доступа',booking:'По предварительной записи',schedule:'Уточните расписание',verify:'Посещение уточняется',outdoor:'Осмотр на открытом воздухе'};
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
