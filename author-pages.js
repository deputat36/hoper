function escape(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}

// Explicit origin supplied by the build; legacy pure-render callers retain the old default.
export function renderAuthorPages(data,catalog,renderVideos,origin="https://prikhoperye.tosborisoglebsk.ru"){
  const dir="/avtory/";
  const profiles=Object.entries(data.contributors).filter(([,a])=>a.publicProfile===true).sort((a,b)=>a[0].localeCompare(b[0]));
  const pages={};
  const page=(path,title,description,crumbs,body,person)=>{
    const trail=[["Прихопёрье","/"],...crumbs];
    const schema={"@context":"https://schema.org","@graph":[{"@type":"BreadcrumbList",itemListElement:trail.map(([name,p],i)=>({"@type":"ListItem",position:i+1,name,item:origin+p}))},...(person?[{"@type":"ProfilePage",url:origin+path,mainEntity:{"@type":"Person",name:person.name,description:person.projectDescription}}]:[])]};
    return `<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${origin+path}">
<meta property="og:type" content="website"><meta property="og:locale" content="ru_RU">
<meta property="og:site_name" content="Прихопёрье — народный путеводитель">
<meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${origin+path}"><meta property="og:image" content="${origin}/media/brand-mark.png">
<link rel="icon" href="/media/mark.png?v=3"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/guide.css">
<script type="application/ld+json">${JSON.stringify(schema).replaceAll("<","\\u003c")}</script>
<script type="module" src="/guide-actions.js?v=authors-1"></script>
</head><body>
<a class="skip-link" href="#guide-content">К содержанию</a>
<header class="site-head"><div class="wrap header-row"><a class="wordmark" href="/" aria-label="Прихопёрье, главная"><img class="brand-icon" src="/media/brand-mark.png?v=3" width="96" height="96" alt=""><span>Прихопёрье<small>Народный путеводитель</small></span></a><nav class="site-nav" aria-label="Основная навигация"><a href="/mesta/">Места</a><a href="/marshruty/">Маршруты</a><a href="/avtory/" aria-current="${person?"false":"page"}">Авторы</a><a href="/pomoch/">Помочь</a></nav><a class="header-trip" href="/#planner"><span>Мой маршрут</span></a></div></header>
<main id="guide-content" class="guide wrap"><nav class="breadcrumbs" aria-label="Путь по сайту"><ol>${trail.map(([name,p],i)=>i===trail.length-1?`<li aria-current="page">${escape(name)}</li>`:`<li><a href="${p}">${escape(name)}</a></li>`).join("")}</ol></nav>
${body}
</main><footer class="site-foot"><div class="wrap footer-row"><a class="wordmark" href="/"><img class="brand-icon" src="/media/brand-mark.png?v=3" width="96" height="96" alt=""><span>Прихопёрье<small>Народный путеводитель</small></span></a><nav aria-label="Навигация внизу страницы"><a href="/mesta/">Каталог мест</a><a href="/avtory/">Авторы</a><a href="/pomoch/">Как помочь</a><a href="/video/">Видеотека</a><a href="/partneram/">Партнёрам</a></nav></div></footer><div id="guide-toast" class="toast" role="status" hidden></div></body></html>
`;
  };
  const authorCount=id=>data.videos.filter(v=>v.published===true&&v.contributorId===id).length;
  const cards=profiles.map(([id,a])=>`<article class="route-card"><div class="route-label">Авторский проект</div><h3><a href="${dir+id}/">${escape(a.projectName)}</a></h3><p>${escape(a.name)}</p><p>${escape(a.projectDescription)}</p><p class="route-meta">${authorCount(id)?authorCount(id)+" видео в путеводителе":"Подборка материалов готовится"}</p></article>`).join("\n");
  const heading=(k,h,p)=>`<div class="guide-heading"><p class="guide-kicker">${escape(k)}</p><h1>${escape(h)}</h1><p class="guide-lead">${escape(p)}</p></div>`;
  pages[dir]=page(dir,"Авторы и краеведы — Прихопёрье","Знакомьтесь с авторами, путешественниками и краеведами народного путеводителя Прихопёрье.",[["Авторы",dir]],heading("Люди Прихопёрья","Авторы путеводителя","Путешествия, краеведение и природа глазами людей, которые исследуют родной край.")+`<section class="guide-section" aria-labelledby="authors-h"><h2 id="authors-h">Авторские проекты</h2><div class="routes-grid">${cards}</div></section><section class="guide-section guide-narrow" aria-labelledby="join-h"><h2 id="join-h">Хотите поделиться своими материалами?</h2><p>Предложите видеоролики, фотографии, исследования или уточнения о местах. Материалы проходят редакционную проверку и публикуются с согласия автора и указанием авторства.</p><div class="guide-actions"><a class="button primary" href="/pomoch/">Предложить материал</a></div></section>`);
  for(const [id,a] of profiles){
    const path=dir+id+"/", own=data.videos.filter(v=>v.published===true&&v.contributorId===id);
    const playlists=(data.playlists||[]).filter(p=>p.contributorId===id);
    const places=new Set(own.flatMap(v=>v.placeIds)),routes=new Set(own.flatMap(v=>v.routeIds));
    const links=(items,ids)=>items.filter(x=>ids.has(x.id)).map(x=>`<li><a href="${escape(x.path)}">${escape(x.name)}</a></li>`).join("");
    const relatedPlaces=links(catalog.places,places),relatedRoutes=links(catalog.routes,routes);
    const playlistBlock=playlists.length?`<section class="guide-section" aria-labelledby="playlists-h"><h2 id="playlists-h">Подборки VK Видео</h2><p>Ссылки на плейлисты проекта. Состав и доступность отдельных видеозаписей уточняются.</p><div class="routes-grid">${playlists.map((p,i)=>`<article class="route-card"><h3><a href="${escape(p.url)}" target="_blank" rel="noopener noreferrer">${escape(p.title||"Подборка "+(i+1))}</a></h3><p class="route-meta">Открыть на VK Видео</p></article>`).join("")}</div></section>`:"";
    const body=heading("Авторский проект",a.projectName,a.projectDescription)+`<div class="guide-narrow"><p><strong>Автор — ${escape(a.name)}</strong></p><p>Материалы автора, размещённые в путеводителе, сопровождаются ссылками на оригиналы.</p></div>`+(renderVideos("author",id,data)||'<section class="guide-section" aria-labelledby="videos-empty"><h2 id="videos-empty">Видео в путеводителе</h2><p>Редакция готовит подборку. Здесь появятся проверенные видеоролики, связанные с местами и маршрутами.</p></section>')+playlistBlock+(relatedPlaces?`<section class="guide-section" aria-labelledby="author-places"><h2 id="author-places">Места в видео автора</h2><ul>${relatedPlaces}</ul></section>`:"")+(relatedRoutes?`<section class="guide-section" aria-labelledby="author-routes"><h2 id="author-routes">Маршруты в видео автора</h2><ul>${relatedRoutes}</ul></section>`:"")+`<div class="guide-actions"><a class="button outline" href="/video/">Видеотека</a><a class="button outline" href="/avtory/">Все авторы</a><a class="button outline" href="/mesta/">Каталог мест</a></div>`;
    pages[path]=page(path,a.projectName+" — "+a.name+" | Прихопёрье",a.projectDescription+" Автор — "+a.name+".",[["Авторы",dir],[a.projectName,path]],body,a);
  }
  return pages;
}
