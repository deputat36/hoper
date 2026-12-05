import {normalize} from './unified-navigation.mjs';
import {relationNames} from './history-core.mjs';
const domain="https://prikhoperye.tosborisoglebsk.ru";
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function linkItems(p){
 return p.links.map(l=>'<li class="guide-list-item"><div><p class="guide-list-location">'+esc(relationNames[l.kind])+' · '+esc(l.place.locality)+' · '+esc(l.place.region)+'</p><h3><a href="'+esc(l.place.path)+'">'+esc(l.place.name)+'</a></h3><p>'+esc(l.evidence.text)+'</p><small><a href="'+esc(l.source.url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.source.label)+'</a> · Сверено <time datetime="'+esc(l.source.checked)+'">'+esc(l.source.checked)+'</time></small></div></li>').join('');
}
export function renderHistoryDirectory(page,rows){
 const ordered=[...rows].sort((a,b)=>a.name.localeCompare(b.name,'ru'));
 const block='<p>Исторических личностей: '+rows.length+'</p><div class="guide-actions">'+ordered.map(p=>'<a class="button outline" href="#'+esc(p.id)+'">'+esc(p.name)+'</a>').join('')+'</div>'+ordered.map(p=>'<section class="guide-section" id="'+esc(p.id)+'"><h2><a href="'+esc(p.path)+'">'+esc(p.name)+'</a></h2><p class="guide-kicker">'+esc(p.role)+'</p><p>'+esc(p.summary)+'</p><p>'+esc([...new Set(p.links.map(l=>l.place.locality))].join(' · '))+'</p><p><a class="button outline" href="'+esc(p.path)+'">История и связанные места ('+p.links.length+')</a></p></section>').join('');
 const marker=/<!-- historical-people:start -->[\s\S]*?<!-- historical-people:end -->/;
 if(!marker.test(page))throw Error('Missing historical people marker');
 return page.replace(marker,()=> '<!-- historical-people:start -->\n'+block+'\n<!-- historical-people:end -->');
}
export function renderPersonPage(directory,p){
 directory=normalize(directory,"lyudi/index.html");
 const canonical=domain+p.path,title=p.name+' — история и памятные места Прихопёрья',description=p.summary;
 const schema=JSON.stringify({'@context':'https://schema.org','@graph':[{'@type':'Person','@id':canonical+'#person',name:p.name,alternateName:p.aliases,description:p.summary,url:canonical},{'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Прихопёрье',item:domain+'/'},{'@type':'ListItem',position:2,name:'Исторические личности',item:domain+'/lyudi/'},{'@type':'ListItem',position:3,name:p.name,item:canonical}]}]}).replace(/</g,'\\u003c');
 let top=directory.slice(0,directory.indexOf('<main id="guide-content"'));
 top=top.replace(/<title>[^<]+<\/title>/,()=>'<title>'+esc(title)+'</title>').replace(/<meta name="description" content="[^"]+">/,()=>'<meta name="description" content="'+esc(description)+'">').replace(/(<link rel="canonical" href=")[^"]+/,()=>'<link rel="canonical" href="'+canonical).replace(/(<meta property="og:url" content=")[^"]+/,()=>'<meta property="og:url" content="'+canonical).replace(/<meta property="og:title" content="[^"]+">/,()=>'<meta property="og:title" content="'+esc(title)+'">').replace(/<meta property="og:image" content="[^"]+">/,()=>'<meta property="og:image" content="'+domain+'/media/brand-mark.png">').replace('</head>',()=>'<meta property="og:description" content="'+esc(description)+'"><script type="application/ld+json">'+schema+'</script></head>');
 const names=p.aliases.length?'<p>Другие имена и варианты написания: '+esc(p.aliases.join(' · '))+'</p>':'';
 const sources=[...new Map(p.links.map(l=>[l.evidence.source,l.source])).entries()];
 const content='<main id="guide-content" class="guide wrap"><nav class="breadcrumbs" aria-label="Путь по сайту"><ol><li><a href="/">Прихопёрье</a></li><li><a href="/lyudi/">Исторические личности</a></li><li aria-current="page">'+esc(p.name)+'</li></ol></nav><article id="'+esc(p.id)+'"><div class="guide-heading"><p class="guide-kicker">'+esc(p.role)+'</p><h1>'+esc(p.name)+'</h1><p class="guide-lead">'+esc(p.summary)+'</p>'+names+'<p>Историческая справка о связи с краем, не полная биография.</p><div class="guide-actions"><a class="button outline" href="#related-places-h">Связанные места ('+p.links.length+')</a><a class="button outline" href="#history-sources-h">Источники</a></div></div><section class="guide-section" aria-labelledby="related-places-h"><h2 id="related-places-h">Связанные места</h2><p>Исторические связи не означают, что здание открыто для посещения. Условия визита уточняйте в карточках мест.</p><ul class="guide-list">'+linkItems(p)+'</ul></section><section class="guide-section" aria-labelledby="history-sources-h"><h2 id="history-sources-h">Источники и материалы</h2><ul>'+sources.map(([id,s])=>'<li><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.label)+'</a> · <time datetime="'+esc(s.checked)+'">'+esc(s.checked)+'</time></li>').join('')+'</ul></section><p><a href="/lyudi/#'+esc(p.id)+'">К списку личностей</a> · <a href="/pomoch/">Предложить исторические сведения</a></p></article></main>';
 const html=top+content+directory.slice(directory.indexOf('<footer class="site-foot"'));
 const path=p.path.slice(1)+'index.html';
 return normalize(html,path);
}
export function patchHistorySitemap(xml,rows){
 const clean=xml.replace(/<url><loc>https:\/\/prikhoperye\.tosborisoglebsk\.ru\/lyudi\/[a-z0-9-]+\/<\/loc><\/url>/g,'');
 if(!clean.includes('</urlset>'))throw Error('Invalid sitemap');
 const block=[...rows].sort((a,b)=>a.path.localeCompare(b.path,'en')).map(p=>'<url><loc>'+domain+p.path+'</loc></url>').join('');
 const anchor=clean.includes('<url><loc>'+domain+'/stati/</loc></url>')?'<url><loc>'+domain+'/stati/</loc></url>':'</urlset>';
 return clean.replace(anchor,()=>block+anchor);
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
