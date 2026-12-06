import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import localityPages from '../data/locality-pages.js';
import {guideText as esc} from '../collection-content.js';
import {canNavigate} from '../trip.js';
import {buildInzhavinskyGuide,districtGuideLink,districtGuidePath} from './inzhavinsky-guide.mjs';
const regions={'Воронежская область':'voronezhskaya-oblast','Тамбовская область':'tambovskaya-oblast','Саратовская область':'saratovskaya-oblast','Волгоградская область':'volgogradskaya-oblast'};
const sort=new Intl.Collator('ru-RU');
const key=p=>JSON.stringify([p.region,p.area,p.locality]);
export const localityAnchor=p=>'locality-'+createHash('sha256').update(key(p)).digest('hex').slice(0,16);
export const localityDirectoryUrl=p=>'/territorii/#'+localityAnchor(p);
export function geographicDirectory(catalog){
 const known=new Map(Object.entries(localityPages).map(([slug,p])=>[key(p),'/goroda/'+slug+'/']));
 const groups=new Map();
 for(const p of catalog.places){
  if(!Object.hasOwn(regions,p.region))throw Error('Unknown region '+p.region);
  const k=key(p);
  if(!groups.has(k))groups.set(k,{region:p.region,area:p.area,locality:p.locality,anchor:localityAnchor(p),guide:known.get(k)??null,places:[]});
  groups.get(k).places.push(p);
 }
 const ordered=[...groups.values()].sort((a,b)=>sort.compare(a.region,b.region)||sort.compare(a.area,b.area)||sort.compare(a.locality,b.locality));
 for(const g of ordered)g.places.sort((a,b)=>sort.compare(a.name,b.name)||a.id.localeCompare(b.id));
 return ordered;
}
// A region is a choice of destinations, not a flat list of every attraction.
export function renderRegionChoices(groups, page) {
 const areaGroups=Map.groupBy(groups,g=>g.area);
 const categories=[...page.matchAll(/<h2 id="(list-[a-z]+)">([^<]+)<\/h2>/g)];
 const choices=[...areaGroups].map(([area,localities])=>{
  const district=districtGuideLink(districtGuidePath(localities[0].region,area));
  const count=localities.reduce((n,g)=>n+g.places.length,0);
  const links=localities.map(g=>'<li><a href="'+esc(g.guide??('/territorii/#'+g.anchor))+'">'+esc(g.locality)+'</a><small>'+g.places.length+' · '+(g.guide?'Путеводитель':'Места')+'</small></li>').join('');
  return '<details class="region-choice"><summary><strong>'+esc(area)+'</strong><span>Мест: '+count+' · групп: '+localities.length+'</span></summary><div class="region-choice-body">'+(district?'<p>'+district+'</p>':'')+'<ul>'+links+'</ul></div></details>';
 }).join('');
 return '<section class="region-choices" aria-labelledby="region-choices-h"><h2 id="region-choices-h">Куда поехать</h2><p class="city-note">Мест в каталоге: '+groups.reduce((n,g)=>n+g.places.length,0)+' · Районов и территорий: '+areaGroups.size+'. Выберите территорию или тему.</p><div class="region-choices-grid">'+choices+'</div>'+(categories.length?'<nav class="city-category-nav" aria-label="Места по интересам">'+categories.map(([,id,label])=>'<a href="#'+id+'">'+esc(label)+'</a>').join('')+'</nav>':'')+'</section>';
}
export async function buildGeographicDirectory(catalog){
 const groups=geographicDirectory(catalog);
 const all=Map.groupBy(groups,g=>g.region);
 const nav='<nav class="geo-region-nav" aria-label="Области">'+[...all].map(([name,items])=>'<a href="#region-'+regions[name]+'">'+esc(name)+' <span>'+items.reduce((n,g)=>n+g.places.length,0)+'</span></a>').join('')+'</nav>';
 const summary='<p class="geo-summary"><strong>'+catalog.places.length+' мест</strong> · '+groups.length+' территориальных групп · '+new Set(groups.map(g=>JSON.stringify([g.region,g.area]))).size+' районов и территорий · '+all.size+' области. Это охват каталога, не административный реестр. Окрестности и межрайонные территории сохраняются в формулировках источника каталога.</p>';
 const renderDistrictLink=(region,area)=>{
  const link=districtGuideLink(districtGuidePath(region,area));
  return link ? '<p class="geo-region-link">'+link+'</p>' : '';
 };
 const body=[...all].map(([name,items])=>{
  const areas=Map.groupBy(items,g=>g.area);
  return '<section class="geo-region" id="region-'+regions[name]+'"><h2><a href="/territorii/'+regions[name]+'/">'+esc(name)+'</a></h2>'+[...areas].map(([area,locs])=>'<section class="geo-area"><h3>'+esc(area)+' <small>'+locs.reduce((n,g)=>n+g.places.length,0)+' мест</small></h3><div class="geo-localities">'+locs.map(g=>{
    const near=g.places.find(canNavigate)??g.places[0];
    return '<details class="geo-locality" id="'+g.anchor+'" data-region="'+esc(g.region)+'" data-area="'+esc(g.area)+'" data-locality="'+esc(g.locality)+'"><summary><strong>'+esc(g.locality)+'</strong><span>'+g.places.length+' мест</span></summary><div class="geo-locality-body">'+(g.guide?'<a class="button outline" href="'+g.guide+'">Мини-путеводитель</a>':'')+'<a class="button outline" href="/?near='+esc(near.id)+'#catalog">В каталоге</a><ul>'+g.places.map(p=>'<li data-geo-category="'+esc(p.category)+'"><a data-geo-place="'+esc(p.id)+'" href="'+esc(p.path)+'">'+esc(p.name)+'</a></li>').join('')+'</ul></div></details>';
  }).join('')+'</div>'+renderDistrictLink(name,area)+'</section>').join('')+'</section>';
 }).join('\n');
 const path=new URL('../territorii/index.html',import.meta.url);
 let html=await readFile(path,'utf8');
 const marker=/<!-- geographic-directory:start -->[\s\S]*?<!-- geographic-directory:end -->/;
 if(!marker.test(html))throw Error('Missing geographic directory marker');
 html=html.replace(marker,()=> '<!-- geographic-directory:start -->\n'+summary+nav+body+'\n<!-- geographic-directory:end -->');
 await writeFile(path,html);
 // All four existing region guides retain their original content.
 for(const [name,slug] of Object.entries(regions)){
  const url=new URL('../territorii/'+slug+'/index.html',import.meta.url);
  const page=await readFile(url,'utf8');
  const block='<p class="geo-region-link"><a class="button outline" href="/territorii/#region-'+slug+'">Все районы и населённые пункты области</a></p>'+[...new Set(all.get(name)?.map(group=>group.area))]
   .map(area=>renderDistrictLink(name,area)).join('');
  const m=/<!-- geographic-link:start -->[\s\S]*?<!-- geographic-link:end -->/;
  const out='<!-- geographic-link:start -->'+renderRegionChoices(all.get(name)??[],page)+block+'<!-- geographic-link:end -->';
  const updated=m.test(page)?page.replace(m,()=>out):page.replace(/(<\/div>\s*<ul class="guide-tags">)/,(_,a)=>a.replace('</div>','</div>'+out));
  if(!updated.includes(out))throw Error('Missing region insertion point '+name);
  if(page!==updated)await writeFile(url,updated);
 }
 await buildInzhavinskyGuide(catalog,groups);
}
