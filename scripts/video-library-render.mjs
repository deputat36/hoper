import {normalize} from './unified-navigation.mjs';
function escape(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}

export function renderLibraryPage(rows,options,renderCard){
 const origin="https://prikhoperye.tosborisoglebsk.ru",title="Видеотека путешествий по Прихопёрью",description="Авторские видео о природе, истории и путешествиях по Прихопёрью. Поиск по местам, территориям и авторам.";
 const schema={"@context":"https://schema.org","@graph":[{"@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:"Прихопёрье",item:origin+"/"},{"@type":"ListItem",position:2,name:"Видеотека",item:origin+"/video/"}]}]};
 const select=(id,label,all,items)=>`<label for="${id}">${label}<select id="${id}"><option value="">${all}</option>${items.map(([v,t])=>`<option value="${escape(v)}">${escape(t)}</option>`).join("")}</select></label>`;
 const pairs=values=>values.map(v=>[v,v]);
 const links=(label,items)=>items.length?`<div class="video-related"><p>${label}</p><ul>${items.map(p=>`<li><a href="${escape(p.path)}">${escape(p.name)}</a></li>`).join("")}</ul></div>`:"";
 const cards=rows.map(r=>`<div class="library-entry" data-video-facets="${escape(JSON.stringify(r.facets))}">${renderCard(r.video)}${links("Связанные места",r.linkedPlaces)}${links("Связанные маршруты",r.linkedRoutes)}</div>`).join("\n");
 const content=rows.length?`<section class="guide-section" aria-labelledby="library-h"><h2 id="library-h">Найти видео</h2><p>Ищите по названию ролика, месту или автору. Рядом с роликами есть ссылки на места и маршруты.</p><form id="video-filters" class="video-filters" hidden><label for="video-query">Поиск<input id="video-query" type="search" placeholder="Название, место, автор"></label>${select("video-author","Автор","Все авторы",options.authors)}${select("video-region","Регион","Все регионы",pairs(options.regions))}${select("video-locality","Населённый пункт","Все населённые пункты",pairs(options.localities))}${select("video-theme","Тематика связанных мест","Все темы",pairs(options.themes))}<button class="button outline" type="reset">Сбросить фильтры</button></form><p id="video-count" role="status">Видео: ${rows.length}</p><p id="video-no-results" hidden>Ничего не найдено. Измените условия поиска.</p><div id="video-results" class="vk-video-grid">${cards}</div></section>`:`<section class="guide-section guide-narrow" aria-labelledby="library-h"><h2 id="library-h">Подборка видеоматериалов готовится</h2><p>Редакция проверяет видео, авторство и связи с местами. Уже сейчас можно познакомиться с авторами и перейти к их внешним подборкам.</p><div class="guide-actions"><a class="button primary" href="/avtory/">Посмотреть авторские проекты</a><a class="button outline" href="/mesta/">Каталог мест</a></div></section>`;
 return normalize(`<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} — Прихопёрье</title>
<meta name="description" content="${description}">
${rows.length?"":'<meta name="robots" content="noindex,follow">\n'}<link rel="canonical" href="${origin}/video/">
<meta property="og:type" content="website"><meta property="og:locale" content="ru_RU">
<meta property="og:site_name" content="Прихопёрье — народный путеводитель"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${origin}/video/"><meta property="og:image" content="${origin}/media/brand-mark.png">
<link rel="icon" href="/media/mark.png?v=3"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/guide.css"><link rel="stylesheet" href="/video-library.css">
<script type="application/ld+json">${JSON.stringify(schema)}</script><script type="module" src="/video-library-page.js?v=filter-url-1"></script>
</head><body><a class="skip-link" href="#guide-content">К содержанию</a>
<header class="site-head"><div class="wrap header-row"><a class="wordmark" href="/" aria-label="Прихопёрье, главная"><img class="brand-icon" src="/media/brand-mark.png?v=3" width="96" height="96" alt=""><span>Прихопёрье<small>Народный путеводитель</small></span></a><nav class="site-nav" aria-label="Основная навигация"><a href="/mesta/">Места</a><a href="/marshruty/">Маршруты</a><a href="/video/" aria-current="page">Видео</a><a href="/avtory/">Авторы</a></nav><a class="header-trip" href="/#planner"><span>Мой маршрут</span></a></div></header>
<main id="guide-content" class="guide wrap"><nav class="breadcrumbs" aria-label="Путь по сайту"><ol><li><a href="/">Прихопёрье</a></li><li aria-current="page">Видеотека</li></ol></nav><div class="guide-heading"><p class="guide-kicker">Путешествия глазами авторов</p><h1>${title}</h1><p class="guide-lead">${description}</p></div>
${content}
<section class="guide-section guide-narrow" aria-labelledby="video-author-h"><h2 id="video-author-h">Люди, которые исследуют родной край</h2><p>Знакомьтесь с авторами и предлагайте собственные материалы. Оригиналы роликов открываются в VK Видео.</p><div class="guide-actions"><a class="button outline" href="/avtory/">Авторы</a><a class="button outline" href="/pomoch/">Предложить материал</a></div></section>
</main><footer class="site-foot"><div class="wrap footer-row"><a class="wordmark" href="/"><img class="brand-icon" src="/media/brand-mark.png?v=3" width="96" height="96" alt=""><span>Прихопёрье<small>Народный путеводитель</small></span></a><nav aria-label="Навигация внизу страницы"><a href="/mesta/">Каталог мест</a><a href="/avtory/">Авторы</a><a href="/pomoch/">Как помочь</a><a href="/partneram/">Партнёрам</a></nav></div></footer></body></html>
`,'video/index.html');
}
