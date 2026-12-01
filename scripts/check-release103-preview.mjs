// Temporary deterministic preview for release 103. Removed before merge.
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:32*1024*1024});
const tmp=await mkdtemp(join(tmpdir(),'hoper-103-'));
const ids=['tambov-vyazovoe-park','tambov-vyazovoe-predtechensky-well','tambov-rzhaksa-skazka','tambov-rzhaksa-bolshaya-nikolsky-church'];
try{
 const patch=JSON.parse(await readFile('docs/release-103-places.json','utf8'));
 patch.base=run('git',['rev-parse','HEAD']).trim();
 const file=join(tmp,'patch.json');await writeFile(file,JSON.stringify(patch));
 console.log(run('python',['scripts/apply-release.py',file,'--write']));
 const path='data/catalog.js';let raw=await readFile(path,'utf8');let catalog=JSON.parse(raw.slice(raw.indexOf('export default ')+15).trim().replace(/;$/,''));
 const route=catalog.routes.find(r=>r.id==='vyazovoe-savala');if(!route)throw Error('Missing route vyazovoe-savala');
 route.stops=['tambov-vyazovoe-park','tambov-vyazovoe-john-baptist','tambov-vyazovoe-savala-waterfall','tambov-vyazovoe-simkina-gora','tambov-vyazovoe-predtechensky-well'];
 route.summary='Пять остановок муниципального маршрута «Красоты земли Вязовской»: сельский парк, деревянный храм, рукотворный перепад на Савале, Симкина гора и Предтеченский колодец.';
 route.visit='Муниципальный маршрут описан как 6 км и около 3 часов на все пять остановок. Это не время осмотра каждой точки. На портале у объектов пока нет подтверждённых точек для навигации; уточняйте начало и подъезды у организатора.';
 const church=catalog.places.find(p=>p.id==='tambov-rzhaksa-bolshaya-nikolsky-church');
 if(!church)throw Error('Missing new church');
 church.lat=52.118987;church.lon=42.217991;church.precision='place';church.nav=false;
 await writeFile(path,'export default '+JSON.stringify(catalog)+';\n');
 const csvPath='data/places.csv';let csv=await readFile(csvPath,'utf8');const lines=csv.split('\n');const row=lines.findIndex(line=>line.startsWith(church.id+';'));if(row<0)throw Error('New church CSV row missing');const cols=lines[row].split(';');if(cols.length<18)throw Error('Unexpected CSV schema for church');cols[8]='52.118987';cols[9]='42.217991';cols[10]='Объект';lines[row]=cols.join(';');await writeFile(csvPath,lines.join('\n'));
 const registryPath='data/entity-registry.js';let registryRaw=await readFile(registryPath,'utf8');const registry=JSON.parse(registryRaw.slice(registryRaw.indexOf('export default ')+15).trim().replace(/;$/,''));const rzhaksaArea=registry.areas.find(a=>a.name==='Ржаксинский муниципальный округ');if(!rzhaksaArea)throw Error('Missing Rzhaksa area registry');if(!registry.localities.some(x=>x.areaId===rzhaksaArea.id&&x.name==='с. Большая Ржакса'))registry.localities.push({id:'geo-locality-080',areaId:rzhaksaArea.id,name:'с. Большая Ржакса',kind:'catalog_label'});await writeFile(registryPath,'export default '+JSON.stringify(registry)+';\\n');
 run('node',['scripts/build-place-cards.mjs']);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const stopIds=route.stops,placeById=new Map(catalog.places.map(p=>[p.id,p]));
 const tone=id=>id.includes('park')?'leisure':id.includes('church')?'history':id.includes('well')?'nature':'nature';
 const routeNote=id=>id==='tambov-vyazovoe-john-baptist'?'Вход или подъезд уточняется':'Ориентир по населённому пункту; точка для навигатора не подтверждена';
 const items=stopIds.map((id,i)=>{const p=placeById.get(id);if(!p)throw Error('Missing stop '+id);return '<li class="guide-list-item" style="--tone:var(--'+tone(id)+')"><span class="guide-list-icon"><span class="stop-number" aria-hidden="true">'+(i+1)+'</span></span><div><h3><a href="'+esc(p.path)+'">'+esc(p.name)+'</a></h3><p class="guide-list-location">'+esc(p.locality)+'</p><p>'+esc(p.intro)+'</p><span class="position-tag caution">'+esc(routeNote(id))+'</span></div></li>';}).join('');
 const routePath='marshruty/vyazovoe-savala/index.html';let html=await readFile(routePath,'utf8');
 html=html.replace('<title>Долина Савалы у Вязового — маршрут | Прихопёрье</title>','<title>Долина Савалы у Вязового: 5 остановок, 6 км | Прихопёрье</title>');
 html=html.replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="Пять остановок муниципального маршрута «Красоты земли Вязовской»: парк, храм, водопад на Савале, Симкина гора и Предтеченский колодец. 6 км, около 3 часов.">');
 html=html.replace(/<meta property="og:title" content="[^"]*">/,'<meta property="og:title" content="Долина Савалы у Вязового: 5 остановок, 6 км">');
 html=html.replace(/<meta property="og:description" content="[^"]*">/,'<meta property="og:description" content="Пять остановок официального маршрута по Вязовому, Савале и Симкиной горе.">');
 html=html.replace(/<p class="guide-lead">[^<]*<\/p>/,'<p class="guide-lead">Пять остановок официального маршрута «Красоты земли Вязовской»: сельский парк, деревянный храм, рукотворный перепад на Савале, Симкина гора и Предтеченский колодец.</p>');
 html=html.replace('Остановок 3 · точек для навигатора 0','Остановок 5 · точек для навигатора 0');
 html=html.replace('Сверьте полный порядок остановок с опубликованным описанием. Уточните состояние грунтовых подъездов и береговых троп.','Муниципальный маршрут: 6 км и около 3 часов на все пять остановок. Эти параметры относятся ко всей экскурсии, а не к отдельному месту. Уточните подъезды и состояние береговых троп перед поездкой.');
 const plan=stopIds.join(',');
 html=html.replace(/data-guide-plan="[^"]*"/,'data-guide-plan="'+plan+'"');
 html=html.replace(/href="\/\?trip=[^"]*"/,'href="/?trip='+encodeURIComponent(plan)+'&amp;move=auto#planner"');
 html=html.replace(/<ol class="guide-list">[\s\S]*?<\/ol>/,'<ol class="guide-list">'+items+'</ol>');
 const note='<section class="guide-section" aria-labelledby="route-scope-h"><h2 id="route-scope-h">Официальный маршрут и карта Прихопёрья</h2><p>В муниципальном описании маршрут включает пять остановок: парк села Вязовое, Иоанно-Предтеченский храм, водопад на Савале, Симкину гору и святой источник «Предтеченский колодец». Для всей экскурсии указаны 6 км и около 3 часов.</p><p>Все пять остановок теперь имеют отдельные карточки на портале. Однако точные точки подъезда и начала прогулки пока не подтверждены, поэтому карта не предлагает навигационный трек. Не считайте координаты населённого пункта точкой входа к объекту.</p><p><a href="https://tur-zherdevskiy.ru/chto-posmotret/ekskursionnye-marshruty-123793.html" target="_blank" rel="noopener noreferrer">Официальное описание маршрута Жердевского округа</a></p></section>';
 html=html.replace('<section class="guide-section" aria-labelledby="sources-h">',note+'<section class="guide-section" aria-labelledby="sources-h">');
 await writeFile(routePath,html);
 const indexPath='marshruty/index.html';let index=await readFile(indexPath,'utf8');
 index=index.replace('<p>Речная прогулка, окрестности Симкиной горы и храм в селе по описанию муниципального путеводителя.</p><p class="route-meta caution">3 остановки · точки для навигатора уточняются</p>','<p>Пять остановок муниципального маршрута: парк, деревянный храм, рукотворный водопад на Савале, Симкина гора и Предтеченский колодец. 6 км, около 3 часов на всю экскурсию.</p><p class="route-meta caution">5 остановок · точки для навигатора уточняются</p>');
 await writeFile(indexPath,index);
 const files=[...new Set([...run('git',['diff','--name-only']).trim().split('\n').filter(Boolean),...run('git',['ls-files','--others','--exclude-standard']).trim().split('\n').filter(Boolean)])].sort();
 console.log('RELEASE103_FILES '+JSON.stringify(files));
 for(const path of files){
  const after=await readFile(path,'utf8');let before='';
  try{before=run('git',['show','HEAD:'+path]);}catch{}
  let start=0;while(start<before.length&&start<after.length&&before[start]===after[start])start++;
  let tail=0;while(tail<before.length-start&&tail<after.length-start&&before[before.length-1-tail]===after[after.length-1-tail])tail++;
  const replacement=after.slice(start,after.length-tail),end=before.length-tail;
  const chunks=[];for(let i=0;i<replacement.length;i+=10000)chunks.push(replacement.slice(i,i+10000));
  console.log('RELEASE103_META '+JSON.stringify({path,start,end,chunks:chunks.length,untracked:before.length===0}));
  for(let i=0;i<chunks.length;i++)console.log('RELEASE103_CHUNK '+JSON.stringify({path,i,text:chunks[i]}));
 }
}finally{
 run('git',['restore','--worktree','--','.']);
 run('git',['clean','-fd','--',...ids.map(id=>'mesta/'+id)]);
 await rm(tmp,{recursive:true,force:true});
}
