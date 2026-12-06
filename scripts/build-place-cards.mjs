import { readFile, writeFile, mkdir } from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {serializePackedCatalog} from './catalog-compact.mjs';
import {validateEvents,eventRows} from '../event-core.js';
import {patchCalendar,patchVenueEvents} from './event-pages.mjs';
import {providerRows} from './provider-core.mjs';
import {patchPlaceServices,renderProviderDirectory} from './provider-pages.mjs';
import {navigationRows} from './navigation-core.mjs';
import {patchNavigationPoints,serializeNavigationIndex} from './navigation-pages.mjs';
import {mediaRows} from './media-core.mjs';
import {renderMediaLibrary,patchMediaLink} from './media-pages.mjs';
import {historicalRows} from './history-core.mjs';
import {timelineRows} from './timeline-core.mjs';
import {articleRows} from './article-core.mjs';
import {renderArticleDirectory,renderArticlePage,patchPlaceArticles,patchArticleSitemap} from './article-pages.mjs';
import {renderTimeline,patchPlaceTimeline} from './timeline-pages.mjs';
import {renderHistoryDirectory,patchHistoricalPeople,renderPersonPage,patchHistorySitemap} from './history-pages.mjs';
const eventData=JSON.parse(await readFile(new URL('../data/events.json',import.meta.url),'utf8'));
validateEvents(eventData,catalog);
import { canNavigate, hasMapPoint, placeMapUrl } from '../trip.js';
import { fields, placeType, resolvePlaceProfileKey } from './place-types.mjs';
import { buildPublicGuides } from './public-guides.mjs';
import {journeyRecommendations,journeyDistanceLabel} from '../journey-recommendations.js';
import {recommendationHolds,validateRecommendationHolds} from '../trip-readiness.js?v=2';
import {localityDirectoryUrl} from './geographic-guides.mjs';
import {districtGuideLink,districtGuidePath} from './inzhavinsky-guide.mjs';
import { patchPlaceInsightsPage, snapshotDate } from './place-insights-page.mjs';
import featureData from '../data/place-features.js';
import videoCatalog from '../data/videos.js';
import { publishedPlaceVideoCounts, renderVideoSection, validateVideoCatalog,parseVkVideoSource } from '../vk-videos.js';
import {buildPhotoQueue,photoCategoryLabels} from './photo-queue.mjs';

const { sources: sourceIndex, places: editorial, relations = [] } = JSON.parse(await readFile(new URL('../data/place-visits.json', import.meta.url), 'utf8'));
validateRecommendationHolds(catalog, {sources:sourceIndex, places:editorial});
const snapshotAsOf = snapshotDate(sourceIndex);
const formatDistance = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const formatDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeZone: 'UTC' });
const photoQueue = buildPhotoQueue(catalog);
validateVideoCatalog(videoCatalog,catalog.places,catalog.routes);
const mediaView=mediaRows(catalog,videoCatalog,parseVkVideoSource);
const photoRequests = Object.fromEntries(photoQueue.missing.map(p=>[p.id,p.hint]));
const accessLabels = {
  booking: 'По предварительной записи', schedule: 'По расписанию', outdoor: 'На открытом воздухе',
  restricted: 'Особые правила доступа', verify: 'Условия посещения уточняются',
};
import {relationLabels,validateRelations} from '../relation-core.js';
validateRelations(catalog,{sources:sourceIndex,relations});
const providers=JSON.parse(await readFile(new URL('../data/providers.json',import.meta.url),'utf8'));
const providerView=providerRows(providers,catalog,{sources:sourceIndex,places:editorial});
const navigationData=JSON.parse(await readFile(new URL('../data/navigation-points.json',import.meta.url),'utf8'));
const navigationView=navigationRows(navigationData,catalog,{sources:sourceIndex,places:editorial});
const timelineView=timelineRows(JSON.parse(await readFile(new URL('../data/historical-timeline.json',import.meta.url),'utf8')),catalog,{sources:sourceIndex,places:editorial});
const articleView=articleRows(JSON.parse(await readFile(new URL('../data/articles.json',import.meta.url),'utf8')),catalog,{sources:sourceIndex,places:editorial},JSON.parse(await readFile(new URL('../data/historical-people.json',import.meta.url),'utf8')),JSON.parse(await readFile(new URL('../data/historical-timeline.json',import.meta.url),'utf8')));
const historicalView=historicalRows(JSON.parse(await readFile(new URL('../data/historical-people.json',import.meta.url),'utf8')),catalog,{sources:sourceIndex,places:editorial});

const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const external = (url, label, className = '') => `<a href="${escape(url)}"${className ? ` class="${className}"` : ''} target="_blank" rel="noopener noreferrer">${escape(label)}</a>`;
const row = (label, value) => `<div><dt>${escape(label)}</dt><dd>${value}</dd></div>`;
const evidenceLink = (id) => `<a class="place-fact-source" href="#evidence-${id}">Источник</a>`;
function factRow(id, { text, source, phone }) {
  const contact = phone ? ` <a href="tel:${escape(phone.number)}">${escape(phone.label)}</a>` : '';
  return row(fields[id], `${escape(text)}${contact} ${evidenceLink(source)}`);
}

function validWebUrl(value) {
  const url = new URL(value);
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
}

function validateEditorial(place, edit, profile) {
  const { sources = {}, facts = {}, questions = [], action } = edit;
  for (const [id, source] of Object.entries(sources)) {
    if (!/^[a-z0-9-]+$/.test(id) || !source.label || !validWebUrl(source.url) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(source.checked) || Number.isNaN(Date.parse(source.checked))) {
      throw new Error(`${place.id}: invalid source ${id}`);
    }
  }
  for (const [id, fact] of Object.entries(facts)) {
    if (!fields[id] || (!profile.priorities.includes(id) && !['location', 'format', 'contacts'].includes(id)) ||
        !fact.text?.trim() || !Object.hasOwn(sources, fact.source)) {
      throw new Error(`${place.id}: invalid fact ${id}`);
    }
    if (fact.phone && (!/^\+[1-9]\d{7,14}$/.test(fact.phone.number) || !fact.phone.label?.trim())) {
      throw new Error(`${place.id}: invalid phone in ${id}`);
    }
  }
  for (const item of questions) {
    if (!item.question?.trim() || !item.answer?.trim() || !Object.hasOwn(sources, item.source)) {
      throw new Error(`${place.id}: invalid question`);
    }
  }
  if (action && (!action.label?.trim() || !Object.hasOwn(sources, action.source) ||
      (action.kind !== undefined && action.kind !== 'map'))) {
    throw new Error(`${place.id}: invalid visit link`);
  }
}

function marked(html, name, body, fallback) {
  const pattern = new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`);
  const replacement = `<!-- ${name}:start -->\n${body}\n<!-- ${name}:end -->`;
  if (pattern.test(html)) return html.replace(pattern, () => replacement);
  if (!fallback?.test(html)) throw new Error(`Missing insertion point: ${name}`);
  return html.replace(fallback, match => `${replacement}\n${match}`);
}

function migrateLayout(html, id) {
  if (html.includes('<!-- place-visit:start -->')) return html;

  const legacy = /<aside class="guide-aside" aria-labelledby="visit-h">([\s\S]*?)<\/aside>/;
  const aside = html.match(legacy)?.[1];
  if (!aside) throw new Error(`${id}: missing visit sidebar`);

  const checked = aside.match(/<div class="visit-verified">[\s\S]*?(?=<div class="guide-actions">)/)?.[0].trim();
  const advice = aside.match(/<details class="visit-more" open><summary>Перед поездкой<\/summary>([\s\S]*?)<\/details>/)?.[1];
  if (!advice) throw new Error(`${id}: missing visit advice`);
  const plan = `<section class="guide-section place-plan" aria-labelledby="planning-h">
<h2 id="planning-h">Перед поездкой</h2>${advice.trim()}
${checked || ''}
</section>`;

  return html
    .replace('<article class="guide-article"', '<article class="guide-article place-page"')
    .replace('<div class="guide-heading">', '<div class="guide-heading place-heading">')
    .replace(/<nav class="place-jumps"[\s\S]*?<\/nav>\n/, '')
    .replace('<div class="guide-detail-grid">', '<div class="guide-detail-grid place-detail-grid">')
    .replace(legacy, '<!-- place-visit:start --><!-- place-visit:end -->')
    .replace('<div class="guide-main">', '<div class="guide-main place-content">')
    .replace(/(<section class="guide-section" aria-labelledby="highlights-h">[\s\S]*?<\/section>)/,
      (_, highlights) => `${highlights}\n${plan}`)
    .replace('href="/guide.css"', 'href="/guide.css?v=places-1"')
    .replace('src="/guide-actions.js"', 'src="/guide-actions.js?v=places-1"');
}

function visitCard(place, profile, edit, quickFacts) {
  const { facts = {}, sources = {}, action } = edit;
  const relocation = edit.relations.find(link => link.type === 'relocated_to' && link.forward);
  const relocationLink = relocation ? '<p class="place-location-note">Музей переехал. <a href="'+escape(relocation.place.path)+'">Открыть действующую площадку</a> · '+evidenceLink(relocation.source)+'</p>' : '';
  const hold = recommendationHolds.get(place.id);
  const exact = canNavigate(place);
  const externalMap = action?.kind === 'map';
  const restricted = place.access === 'restricted';
  const approximate = place.precision === 'locality';
  const address = place.address || place.locality;
  const location = [...new Set([place.locality, place.area, place.region])].join(' · ');
  const distance = !Number.isFinite(place.distanceKm) ? null : place.distanceKm < 1 ? 'Менее 1 км' : `${approximate ? '≈ ' : ''}${formatDistance.format(place.distanceKm)} км`;
  const access = place.access === 'outdoor' && place.category === 'history' ? 'Осмотр снаружи' : accessLabels[place.access];
  const addressLabel = !place.address ? 'Населённый пункт' : exact ? 'Адрес' : 'Адрес или ориентир';
  const unknownPlaceNote = place.locality === place.area
    ? 'Подтверждён район. Точный подход к месту требует проверки.'
    : 'Подтверждён населённый пункт. Точный вход и расстояние не установлены.';
  const precisionNote = externalMap ? 'Ориентир указан на внешней карте. Точка входа уточняется.' :
    !hasMapPoint(place) ? unknownPlaceNote : restricted ? 'Карта показывает общий ориентир. Точку входа сверяйте с правилами посещения.' :
    approximate ? 'Метка на карте указывает населённый пункт. Точный вход уточняйте перед поездкой.' :
    'Вход или подъезд требует уточнения.';
  const mapLabel = exact ? 'На карте' : (approximate || restricted) ? 'Ориентир на карте' : 'Поиск на карте';
  const reservationsFirst = action && (place.category === 'stay' || ['MovieTheater', 'PerformingArtsTheater'].includes(profile.schema));
  const mapFirst = exact && !reservationsFirst;
  const map = hold ? '' : external(placeMapUrl(place), mapLabel, mapFirst ? 'button primary' : 'button outline');
  const website = action ? external(sources[action.source].url, action.label, mapFirst && !externalMap ? 'button outline' : 'button primary') :
    place.official && validWebUrl(place.official) ? external(place.official, profile.sourceLabel, 'button outline') : '';
  const buttons = externalMap ? [website] : mapFirst ? [map, website] : [website, map];
  const phone = facts.booking?.phone ?? facts.contacts?.phone;
  const call = phone ? `<a class="button outline" href="tel:${escape(phone.number)}" aria-label="Позвонить по номеру ${escape(phone.label)}">Позвонить</a>` : '';

  return `<aside class="guide-aside place-visit" aria-labelledby="visit-h">
<h2 id="visit-h">${escape(profile.visit)}</h2>
<p class="place-access${restricted || place.access === 'verify' ? ' caution' : ''}">${escape(access)}</p>
${relocationLink ? relocationLink+'\n' : ''}${hold ? `<p class="place-access caution" data-visit-hold>${escape(facts[hold.field].text)} ${evidenceLink(hold.source)}</p>
` : ''}<dl class="place-key-details">
${row(addressLabel, escape(address))}
</dl>
<div class="guide-actions place-visit-actions">${buttons.join('')}${call}
<button class="button outline" data-guide-trip="${place.id}" type="button" aria-pressed="false" hidden>${icon('route')}<span>В маршрут</span></button>${resolvePlaceProfileKey(place) === 'trail' ? '\n<a class="button outline" href="/#planner">Открыть мой маршрут</a>' : ''}
<button class="button outline guide-save" data-guide-save="${place.id}" type="button" aria-pressed="false" aria-label="В избранное" title="В избранное" hidden>${icon('bookmark')}</button>
<button class="button outline guide-save" data-guide-share type="button" aria-label="Поделиться карточкой" title="Поделиться карточкой" hidden>${icon('share')}</button>${place.category === 'stay' ? '\n<a class="button outline" href="/sravnenie/?add=' + escape(place.id) + '">Сравнить жильё</a>' : ''}
</div>
${exact ? '' : `<p class="place-location-note">${escape(precisionNote)}</p>`}
${quickFacts.length ? `<dl class="place-key-details place-quick-facts">${quickFacts.map(id => factRow(id, facts[id])).join('\n')}</dl>` : ''}
<a class="place-plan-link" href="#planning-h">Подробности поездки</a>${resolvePlaceProfileKey(place) === 'trail' ? '\n<a class="place-plan-link" href="/marshruty/#route-trails-h">Другие природные маршруты</a>' : ''}
<details class="place-address-details"><summary>Район и расстояние</summary><p>${escape(location)}</p>${!distance || (approximate && place.locality === 'Борисоглебск') ? '' : `<p>От Борисоглебска ${escape(distance.toLowerCase())} по прямой.</p>`}</details>
</aside>`;
}

function editorialDetails(profile, edit, remainingFacts) {
  const { facts = {}, questions = [], sources = {} } = edit;
  const factsHtml = remainingFacts.length ? `<dl class="place-verified-facts">${remainingFacts.map(id => factRow(id, facts[id])).join('\n')}</dl>` : '';
  const toConfirm = profile.checks.filter(([id]) => !Object.hasOwn(facts, id)).map(([, question]) => question);
  const checksHtml = toConfirm.length ? `<details class="place-questions"><summary>Что уточнить перед поездкой</summary>
<ul>${toConfirm.map(question => `<li>${escape(question)}</li>`).join('')}</ul></details>` : '';
  const faq = questions.length ? `<div class="place-questions-list"><h3>Частые вопросы</h3>
${questions.map(({ question, answer, source }) => `<details class="place-questions"><summary>${escape(question)}</summary><p>${escape(answer)} ${evidenceLink(source)}</p></details>`).join('\n')}
</div>` : '';
  const cited = Object.entries(sources);
  const links = cited.length ? `<ul class="place-cited-sources">${cited.map(([id, { label, url, checked }]) =>
    `<li id="evidence-${id}">${external(url, label)} <small>Сверено <time datetime="${checked}">${escape(formatDate.format(new Date(checked)))}</time></small></li>`).join('\n')}</ul>` : '';
  return { factsHtml, faq, checksHtml, links };
}

function relatedPlaces(links) {
  return `<section class="guide-section" aria-labelledby="relations-h">
<h2 id="relations-h">Связанные места</h2>
<ul class="guide-list">${links.map(({ place, label, source }) =>
    `<li class="guide-list-item" style="--tone:var(--${place.category})"><span class="guide-list-icon">${icon(place.category)}</span>
<div><h3><a href="${escape(place.path)}">${escape(place.name)}</a></h3><p>${escape(label)} · ${evidenceLink(source)}</p></div></li>`).join('\n')}</ul>
</section>`;
}

function withSchema(html, profile, place) {
  return html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/,
    (_, start, json, end) => {
      const data = JSON.parse(json);
      const node = data['@graph'][0];
      node['@type'] = profile.schema;
      if (node.address?.streetAddress && place.address) node.address.streetAddress = place.address;
      if (!hasMapPoint(place)) delete node.geo;
      if (place.cover) node.image = new URL(place.cover.src, node.url).href;
      else delete node.image;
      return start + JSON.stringify(data).replaceAll('<', '\\u003c') + end;
    });
}

function withCover(html, cover, place) {
  const original = /<figure class="guide-figure(?: guide-photo" id="place-photo)?">[\s\S]*?<\/figure>/;
  const request = /<div class="place-photo-request">[\s\S]*?<\/div>/;
  if (!cover) {
    const prompt = `<div class="place-photo-request"><span>Фото места пока нет.</span><a href="/pomoch/?place=${escape(place.id)}&amp;topic=photo#contribution-form">Поделиться фотографией</a></div>`;
    const content = '<div class="guide-main place-content">';
    if (original.test(html)) html = html.replace(original, () => prompt);
    else if (!request.test(html)) html = html.replace(content, () => content + '\n' + prompt);
    return html.replace(/(<meta property="og:image" content=")[^"]+("[^>]*>)/, (_, a, b) => a + escape(new URL('/media/brand-mark.png', html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]).href) + b)
      .replace(/(<meta property="og:image:alt" content=")[^"]*("[^>]*>)/, '$1Логотип путеводителя «Прихопёрье»$2');
  }
  if (html.includes('id="place-photo"')) return html;
  const content = '<div class="guide-main place-content">';
  if (!original.test(html) && !request.test(html) && !html.includes(content)) throw new Error(`No place for cover: ${cover.asset}`);
  const figure = `<figure class="guide-figure guide-photo" id="place-photo">
<a href="${escape(cover.src)}" aria-label="Открыть снимок «${escape(cover.caption)}»">
<img src="${escape(cover.src)}" srcset="${escape(cover.thumb)} ${cover.thumbWidth}w, ${escape(cover.src)} ${cover.width}w" sizes="(max-width: 860px) calc(100vw - 32px), 60vw" width="${cover.width}" height="${cover.height}" fetchpriority="high" decoding="async" alt="${escape(cover.alt)}"></a>
<figcaption><span class="photo-title">${escape(cover.caption)} · ${cover.year}</span>
<span>Фото ${escape(cover.author)} · ${external(cover.source, 'Оригинал')} · ${external(cover.licenseUrl, cover.license)} · Размер изменён</span></figcaption>
</figure>`;
  const withFigure = request.test(html) ? html.replace(request, () => figure) : original.test(html) ? html.replace(original, () => figure) :
    html.replace(content, () => content + '\n' + figure);
  return withFigure
    .replace(/(<meta property="og:image" content=")[^"]+(">)/, (_, start, end) => {
      const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
      return start + escape(new URL(cover.src, canonical).href) + end;
    })
    .replace(/(<meta property="og:image:alt" content=")[^"]*(">)/, (_, start, end) => start + escape(cover.alt) + end);
}

function journeySuggestions(place){
  const {sights,conditionalSights,lodging,conditionalLodging,routes}=journeyRecommendations(place,catalog,{relations,asOf:snapshotAsOf});
  const cards=(entries,attribute)=>entries.map(entry=>{
    const p=entry.place,c=p.cover;
    const photo=c?'<div class="nearby-photo"><img src="'+escape(c.thumb)+'" alt="'+escape(c.alt)+'" loading="lazy" decoding="async"><small>Фото '+escape(c.author)+' · '+escape(c.year)+' · <a href="'+escape(c.source)+'" target="_blank" rel="noopener noreferrer">Оригинал</a> · <a href="'+escape(c.licenseUrl)+'" target="_blank" rel="noopener noreferrer">'+escape(c.license)+'</a></small></div>':'';
    const secondary=attribute==='lodging'&&p.category!=='stay';
    return '<li class="nearby-card" data-'+attribute+'-id="'+escape(p.id)+'"'+(secondary?' data-secondary-lodging hidden':'')+'>'+photo+'<div class="nearby-copy"><p class="nearby-meta">'+escape(journeyDistanceLabel(entry))+'</p><h3><a href="'+escape(p.path)+'">'+escape(p.name)+'</a></h3><p>'+escape(p.locality)+' · '+escape(secondary?'Отдых с возможностью ночлега':accessLabels[p.access]??'Условия уточняются')+'</p></div></li>';
  }).join('');
  const nearby=(sights.length||conditionalSights.length)?'<section class="guide-section guide-nearby" aria-labelledby="nearby-h"><div class="section-heading"><div><h2 id="nearby-h">Что посмотреть рядом</h2><p>До 10 км по прямой, не по дороге. Если расстояние неизвестно, показаны места в том же населённом пункте.</p></div><a class="button outline" href="/?view=map&amp;near='+escape(place.id)+'#catalog">Места на карте</a></div>'+
    (sights.length?'<ul class="nearby-grid">'+cards(sights,'nearby')+'</ul>':'')+
    (conditionalSights.length?'<h3>Условия посещения уточняются</h3><p>Перед поездкой подтвердите возможность посещения.</p><ul class="nearby-grid">'+cards(conditionalSights,'nearby')+'</ul>':'')+'</section>':'';
  const allLodging=[...lodging,...conditionalLodging];
  const primary=allLodging.some(entry=>entry.place.category==='stay');
  const secondary=allLodging.some(entry=>entry.place.category!=='stay');
  const group=(entries,conditional)=>entries.length?'<div data-lodging-group'+(entries.every(entry=>entry.place.category!=='stay')?' hidden':'')+'>'+
    (conditional?'<h3>Условия проживания уточняются</h3><p>Перед поездкой подтвердите возможность проживания у владельца.</p>':'')+
    '<ul class="nearby-grid">'+cards(entries,'lodging')+'</ul></div>':'';
  const stay=allLodging.length?'<section class="guide-section guide-nearby" aria-labelledby="lodging-h"'+(primary?'':' hidden')+'><div class="section-heading"><div><h2 id="lodging-h">Где остановиться</h2><p>Варианты в пределах 20 км по прямой или в том же населённом пункте, если расстояние неизвестно. Наличие мест, цены и условия уточняйте у владельцев.</p></div></div>'+group(lodging,false)+group(conditionalLodging,true)+'</section>'+(secondary?'<script type="module" src="/place-lodging.js?v=safety-127-1"></script>':''):'';
  const plans=routes.length?'<section class="guide-section" aria-labelledby="plans-h"><h2 id="plans-h">Входит в готовые маршруты</h2><ul>'+routes.map(r=>'<li><a href="'+escape(r.path)+'">'+escape(r.name)+'</a></li>').join('')+'</ul></section>':'';
  return nearby+stay+plans;
}

// Keep the document order consistent with the visual order on small screens.
const placeMainStart = '<div class="guide-main place-content">\n';
const placeHeroBlock = /<div class="place-hero-media">\n([\s\S]*?)\n<\/div>\n(?=<!-- place-visit:start -->)/;
const placeVisitJump = /<a class="place-visit-jump" href="#visit-h">[\s\S]*?<\/a>/;
function resetPlaceHero(html) {
  const existing = html.match(placeHeroBlock);
  if (existing) {
    if (!html.includes(placeMainStart)) throw Error('Missing place content');
    html = html.replace(placeHeroBlock, '').replace(placeMainStart, () => placeMainStart + existing[1] + '\n');
  }
  return html.replace(placeVisitJump, '');
}
function arrangePlaceHero(html, visitLabel) {
  const cover = /<figure class="guide-figure guide-photo" id="place-photo">[\s\S]*?<\/figure>(?:<!-- media-credit-link:start -->[\s\S]*?<!-- media-credit-link:end -->)?\n?/;
  const image = html.match(cover);
  if (image) {
    if (!html.includes('<!-- place-visit:start -->')) throw Error('Missing visit marker');
    html = html.replace(cover, '').replace('<!-- place-visit:start -->', () =>
      '<div class="place-hero-media">\n' + image[0].trimEnd() + '\n</div>\n<!-- place-visit:start -->');
    const lead = /<p class="guide-lead">[\s\S]*?<\/p>/;
    if (!lead.test(html)) throw Error('Missing place lead');
    html = html.replace(lead, text => text + `<a class="place-visit-jump" href="#visit-h">${escape(visitLabel)}</a>`);
  } else {
    const request = /<div class="place-photo-request">[\s\S]*?<\/div>\n?/;
    const story = /<section class="guide-section" aria-labelledby="story-h">[\s\S]*?<\/section>/;
    const prompt = html.match(request);
    // Compact cards may have highlights but no separate historical narrative.
    const narrative = html.match(story) ?? html.match(/<section class="guide-section" aria-labelledby="highlights-h">[\s\S]*?<\/section>/);
    if (prompt && narrative && prompt.index < narrative.index) {
      html = html.replace(request, '').replace(narrative[0], text => text + '\n' + prompt[0].trimEnd());
    }
  }
  return html.replace(/href="\/guide\.css(?:\?[^"]*)?"/, 'href="/guide.css?v=place-hero-1"');
}

// Compose the reading order only after all entity-specific blocks are generated.
function arrangePlaceSections(html) {
  const planning = /<section class="guide-section place-plan" aria-labelledby="planning-h">[\s\S]*?<\/section>\n?/;
  const nav = /<nav class="place-sections" aria-label="Разделы карточки">([\s\S]*?)<\/nav>/;
  const marker = '<!-- place-sections:end -->\n';
  const plan = html.match(planning);
  if (!plan || !html.includes(marker) || !nav.test(html)) throw Error('Missing place section anchors');
  // Put practical information before long narratives, without moving or rewriting its facts.
  html = html.replace(planning, '').replace(marker, () => marker + plan[0].trimEnd() + '\n');
  const labels = [
    ['planning-h','Перед поездкой'], ['place-events-h','События'],
    ['highlights-h',null], ['insights-h',null],
    ['place-services-h','Услуги'], ['story-h','О месте'],
    ['place-photo',null], ['gallery-h','Галерея'], ['videos-h',null],
    ['place-timeline-h','Хронология'], ['place-people-h','Личности'],
    ['place-articles-h','Статьи'], ['relations-h',null],
    ['plans-h',null], ['nearby-h',null], ['lodging-h',null], ['sources-h',null]
  ];
  return html.replace(nav, (_, content) => {
    const links = [...content.matchAll(/<a href="#([^"]+)"[^>]*>[\s\S]*?<\/a>/g)];
    const byId = new Map(links.map(m => [m[1],m[0]]));
    // Existing links retain their original labels and hidden state.
    const ordered = labels.map(([id,label]) => {
      if (byId.has(id)) { const link=byId.get(id); byId.delete(id); return link; }
      return label && html.includes('id="'+id+'"') ? '<a href="#'+id+'">'+label+'</a>' : '';
    });
    // The standalone navigation renderer removes and appends this exact link.
    // Keep it last so its independent reproducibility check still passes.
    const navigationPoints = byId.get('navigation-points-h') ?? '';
    byId.delete('navigation-points-h');
    // Preserve unknown future links from specialized renderers.
    return '<nav class="place-sections" aria-label="Разделы карточки">'+ordered.join('')+[...byId.values()].join('')+navigationPoints+'</nav>';
  });
}

function renderCard(source, place, edit, profile) {
  const facts = Object.keys(edit.facts ?? {});
  const factOrder = [...new Set([...profile.priorities, 'format', 'location', 'contacts'])];
  // Respect the profile's editorial priority: a sourced opening-hours or ticket
  // note must not lose its place to shorter background text. Keep the full text
  // and source link; do not truncate visit conditions or safety caveats.
  const quickFacts = factOrder.filter(id => facts.includes(id)).slice(0, 2);
  const remainingFacts = factOrder.filter(id => facts.includes(id) && !quickFacts.includes(id));
  const { factsHtml, faq, checksHtml, links } = editorialDetails(profile, edit, remainingFacts);
  let html = withCover(resetPlaceHero(migrateLayout(source, place.id)), place.cover, place);
  html = html.replace(/<p class="guide-kicker">[\s\S]*?<\/p>/,
    () => `<p class="guide-kicker">${icon(place.category)}<span>${escape(profile.label)} · ${escape(place.locality)}</span></p>`);
  html = html.replace(/(<h2 id="story-h">).*?(<\/h2>)/, `$1${escape(profile.story)}$2`);
  html = html.replace(/(<h2 id="highlights-h">).*?(<\/h2>)/, `$1${escape(profile.highlights)}$2`);

  html = marked(html, 'place-visit', visitCard(place, profile, edit, quickFacts));
  const photo = html.includes('id="place-photo"') ? '<a href="#place-photo">Фото</a>' : '';
  const publicRelations = edit.relations.filter(link => link.type !== 'relocated_to' || !link.forward);
  const related = publicRelations.length ? '<a href="#relations-h">Связанные места</a>' : '';
  const suggestions = journeySuggestions(place);
  const nearbyNav = suggestions.includes('id="nearby-h"') ? '<a href="#nearby-h">Рядом</a>' : '';
  const lodgingNav = suggestions.includes('id="lodging-h"') ? '<a href="#lodging-h"'+(suggestions.includes('aria-labelledby="lodging-h" hidden')?' hidden':'')+'>Ночлег</a>' : '';
  const routeNav = suggestions.includes('id="plans-h"') ? '<a href="#plans-h">Маршруты</a>' : '';
  const videoSection = renderVideoSection('place',place.id,videoCatalog);
  const videoNav = videoSection ? '<a href="#videos-h">Видео</a>' : '';
  const navigation = `<nav class="place-sections" aria-label="Разделы карточки"><a href="#highlights-h">${escape(profile.highlights)}</a><a href="#planning-h">Перед поездкой</a>${photo}${related}${nearbyNav}${lodgingNav}${routeNav}${videoNav}<a href="#sources-h">Источники</a></nav>`;
  html = marked(html, 'place-sections', navigation, /<section class="guide-section" aria-labelledby="story-h">/);
  if(videoSection || html.includes('<!-- place-videos:start -->')){
    if(!html.includes('<!-- place-videos:start -->')){
      const navEnd='<!-- place-sections:end -->';
      if(!html.includes(navEnd))throw new Error(place.id+': missing place section navigation marker');
      html=html.replace(navEnd,navEnd+'\n<!-- place-videos:start --><!-- place-videos:end -->');
    }
    html=marked(html,'place-videos',videoSection);
    html=html.replace('href="/guide.css?v=places-1"','href="/guide.css?v=videos-1"')
      .replace('src="/guide-actions.js?v=places-1"','src="/guide-actions.js?v=videos-1"')
      .replace('href="/guide.css"','href="/guide.css?v=videos-1"')
      .replace('src="/guide-actions.js"','src="/guide-actions.js?v=videos-1"');
  }

  const factMarker = '<h2 id="planning-h">Перед поездкой</h2>';
  if (!html.includes('<!-- place-facts:start -->')) {
    html = html.replace(factMarker, `${factMarker}\n<!-- place-facts:start --><!-- place-facts:end -->`);
  }
  html = marked(html, 'place-facts', factsHtml);
  html = marked(html, 'place-questions', faq + checksHtml, /<section class="guide-section" aria-labelledby="sources-h">/);
  if (publicRelations.length || html.includes('<!-- place-relations:start -->')) {
    html = marked(html, 'place-relations', publicRelations.length ? relatedPlaces(publicRelations) : '',
      /<ul class="guide-tags">/);
  }

  const sourceMarker = '<h2 id="sources-h">Источники и ссылки</h2>';
  if (!html.includes('<!-- place-citations:start -->')) {
    html = html.replace(sourceMarker, `${sourceMarker}\n<!-- place-citations:start --><!-- place-citations:end -->`);
  }
  html = marked(html, 'place-citations', links);
  // Replace legacy generated suggestions; preserve separately sourced relations.
  if (!html.includes('<!-- journey-suggestions:start -->')) {
    html = html.replace(/<section class="guide-section guide-nearby" aria-labelledby="nearby-h">[\s\S]*?<\/section>/,'').replace(/<section class="guide-section" aria-labelledby="plans-h">[\s\S]*?<\/section>/,'');
  }
  html = marked(html,'journey-suggestions',suggestions,/<!-- place-editor-link:start -->|<ul class="guide-tags">/);
  const photoLink = !place.cover || Object.hasOwn(photoRequests, place.id)
    ? ` <a href="/pomoch/?place=${place.id}&amp;topic=photo">Предложить фото</a>` : '';
  const editLink = `<p class="place-editor-link"><a href="/pomoch/?place=${place.id}">Предложить уточнение</a>${photoLink}</p>`;
  html = marked(html, 'place-editor-link', editLink, /<ul class="guide-tags">/);
  const districtLink = districtGuideLink(districtGuidePath(place.region,place.area));
  html = marked(html,'place-territory-link',`<p class="geo-region-link"><a href="${escape(localityDirectoryUrl(place))}">Все места: ${escape(place.locality)} · ${escape(place.area)}</a>${districtLink ? ' · ' + districtLink : ''}</p>`,/<ul class="guide-tags">/);
  return patchPlaceInsightsPage(withSchema(html, profile, place), place, { asOf: snapshotAsOf });
}

const placesById = new Map(catalog.places.map(place => [place.id, place]));
const linksById = new Map(catalog.places.map(place => [place.id, []]));
const pairs = new Set();
for (const { from, to, type, source } of relations) {
  const pair = JSON.stringify([[from, to].sort(), type]);
  if (from === to || !placesById.has(from) || !placesById.has(to) || !Object.hasOwn(relationLabels, type) ||
      !Object.hasOwn(sourceIndex, source) || pairs.has(pair)) {
    throw new Error(`Invalid or repeated place relation: ${from}, ${type}, ${to}`);
  }
  pairs.add(pair);
  const [forward, reverse] = relationLabels[type];
  linksById.get(from).push({ place: placesById.get(to), label: forward, source, type, forward: true });
  linksById.get(to).push({ place: placesById.get(from), label: reverse, source, type, forward: false });
}
for (const id of Object.keys(editorial)) {
  if (!placesById.has(id)) throw new Error(`Unknown place ${id}`);
}

const changes = [];
for (const place of catalog.places) {
  const profile = placeType(place);
  const draft = editorial[place.id] ?? {};
  const linkedPlaces = linksById.get(place.id);
  const sourceIds = new Set([
    ...Object.values(draft.facts ?? {}).map(fact => fact.source),
    ...(draft.questions ?? []).map(question => question.source),
    ...(draft.action ? [draft.action.source] : []),
    ...linkedPlaces.map(link => link.source),
  ]);
  const sources = Object.fromEntries([...sourceIds].map(id => {
    if (!Object.hasOwn(sourceIndex, id)) throw new Error(`${place.id}: unknown source ${id}`);
    return [id, sourceIndex[id]];
  }));
  const edit = { ...draft, sources, relations: linkedPlaces };
  validateEditorial(place, edit, profile);
  const path = new URL(`../mesta/${place.id}/index.html`, import.meta.url);
  const before = await readFile(path, 'utf8');
  const after = patchMediaLink(patchNavigationPoints(patchPlaceServices(patchVenueEvents(renderCard(before, place, edit, profile),eventRows(eventData,catalog,place.id)),place.id,providerView),place.id,navigationView),place.id,mediaView);
  const withPeople=patchPlaceArticles(patchPlaceTimeline(patchHistoricalPeople(after,place.id,historicalView),place.id,timelineView),place.id,articleView);
  const composed=arrangePlaceSections(arrangePlaceHero(withPeople,profile.visit));
  if (before !== composed) changes.push([path, composed]);
}
for (const [path, html] of changes) await writeFile(path, html);
const context = Object.fromEntries(catalog.places.filter(p=>Object.hasOwn(featureData.records,p.id))
  .map(p=>[p.id,{id:p.id,category:p.category,distanceKm:p.distanceKm??null}]));
await writeFile(new URL('../data/place-insights-context.js',import.meta.url),
  '// Generated from catalogue and feature records.\nexport default '+JSON.stringify(context,null,2)+';\n');
console.log(`Карточек проверено: ${placesById.size}. Обновлено: ${changes.length}.`);

const formPath = new URL('../pomoch/index.html', import.meta.url);
const formHtml = await readFile(formPath, 'utf8');
const placeOptions = [...catalog.places]
  .sort((a, b) => a.locality.localeCompare(b.locality, 'ru') || a.name.localeCompare(b.name, 'ru'))
  .map(place => {
    const hint = Object.hasOwn(photoRequests, place.id) ? ` data-photo-hint="${escape(photoRequests[place.id])}"` : '';
    return `<option value="${escape(place.id)}"${hint}>${escape(place.name)} · ${escape(place.locality)}</option>`;
  });
const requestCards = photoQueue.priority.filter(p=>p.priority==='specific').map(({id,hint}) => {
  const place = catalog.places.find(item => item.id === id);
  if (!place) throw new Error(`Неизвестное место в списке для съёмки: ${id}`);
  const name = escape(place.name);
  return `<li class="guide-list-item" style="--tone:var(--${place.category})"><span class="guide-list-icon">${icon('pin')}</span><div><h3><a href="${escape(place.path)}">${name}</a></h3><p>${escape(hint)}</p><a href="/pomoch/?place=${id}&amp;topic=photo#contribution-form">Предложить снимок<span class="sr-only"> — ${name}</span></a></div></li>`;
});
const withPlaces = marked(formHtml, 'contribution-places', ['<option value="">Выберите место</option>', ...placeOptions].join('\n'));
const withPriority = marked(withPlaces, 'photo-requests', requestCards.join('\n'));
const groupedRequests = photoQueue.groups.map(group=>`<details class="photo-area" data-region="${escape(group.region)}"><summary><strong>${escape(group.locality)}</strong><span>${escape(group.area)} · ${escape(group.region)} · ${group.items.length} мест</span></summary><ul class="photo-area-list">${group.items.map(p=>`<li data-photo-id="${escape(p.id)}" data-category="${escape(p.category)}"><div><h3><a href="${escape(p.path)}">${escape(p.name)}</a></h3><p>${escape(p.hint)}</p><small>${escape(photoCategoryLabels[p.category]??p.category)}${p.priority==='standard'?'':' · Приоритетная съёмка'}</small></div><a class="button outline" href="/pomoch/?place=${escape(p.id)}&amp;topic=photo#contribution-form">Предложить фото<span class="sr-only"> — ${escape(p.name)}</span></a></li>`).join('')}</ul></details>`).join('\n');
const count = `<p><strong>${photoQueue.missing.length} из ${photoQueue.total}</strong> мест пока без документальной обложки. У ${photoQueue.covered} мест уже есть снимок. Список формируется из каталога.</p>`;
const withCount = marked(withPriority,'photo-coverage',count);
const updatedForm = marked(withCount,'photo-groups',groupedRequests);
if (updatedForm !== formHtml) await writeFile(formPath, updatedForm);

await writeFile(new URL('../data/place-video-counts.js',import.meta.url),
  '// Generated from published video links; do not edit.\nexport default '+JSON.stringify(Object.fromEntries(publishedPlaceVideoCounts(videoCatalog)))+';\n');
await buildPublicGuides(catalog, sourceIndex, eventData);
const calendarPath=new URL('../afisha/index.html',import.meta.url);
const calendarBefore=await readFile(calendarPath,'utf8');
const calendarAfter=patchCalendar(calendarBefore,eventRows(eventData,catalog));
if(calendarBefore!==calendarAfter)await writeFile(calendarPath,calendarAfter);

// Regenerate the planner's evidence index along with public place cards.
await import('./build-visit-readiness.mjs');
const publicJourneyRelations=relations.map(({from,to,type})=>({from,to,type}));
await writeFile(new URL('../data/journey-relations.js',import.meta.url), 'export default '+JSON.stringify(publicJourneyRelations)+';\n');
const providerPath=new URL('../uslugi/index.html',import.meta.url);
const providerBefore=await readFile(providerPath,'utf8');
const providerAfter=renderProviderDirectory(providerBefore,providerView);
if(providerBefore!==providerAfter)await writeFile(providerPath,providerAfter);
await writeFile(new URL('../data/navigation-index.js',import.meta.url),serializeNavigationIndex(navigationView));
const mediaPath=new URL('../media-library/index.html',import.meta.url);
const mediaBefore=await readFile(mediaPath,'utf8');
const mediaAfter=renderMediaLibrary(mediaBefore,mediaView);
if(mediaBefore!==mediaAfter)await writeFile(mediaPath,mediaAfter);
const historicalPath=new URL('../lyudi/index.html',import.meta.url);
const historicalBefore=await readFile(historicalPath,'utf8');
const historicalAfter=renderHistoryDirectory(historicalBefore,historicalView);
if(historicalBefore!==historicalAfter)await writeFile(historicalPath,historicalAfter);
for(const person of historicalView){
  const dir=new URL('..'+person.path,import.meta.url);
  await mkdir(dir,{recursive:true});
  await writeFile(new URL('index.html',dir),renderPersonPage(historicalAfter,person));
}
const historySitemap=new URL('../sitemap.xml',import.meta.url);
// Sitemap is finalized after article pages so generated blocks stay in canonical order.
const timelinePath=new URL('../istoriya/index.html',import.meta.url);
const timelineBefore=await readFile(timelinePath,'utf8');
const timelineAfter=renderTimeline(timelineBefore,timelineView);
if(timelineBefore!==timelineAfter)await writeFile(timelinePath,timelineAfter);
const articlePath=new URL('../stati/index.html',import.meta.url);
const articleDirectory=renderArticleDirectory(await readFile(articlePath,'utf8'),articleView);
await writeFile(articlePath,articleDirectory);
for(const a of articleView){const dir=new URL('..'+a.path,import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL('index.html',dir),renderArticlePage(articleDirectory,a));}
// Put articles at the end first, then insert people immediately before articles.
// This also preserves ordering after an importer appends new place URLs.
const sitemapWithArticles=patchArticleSitemap(await readFile(historySitemap,'utf8'),articleView);
await writeFile(historySitemap,patchHistorySitemap(sitemapWithArticles,historicalView));
await writeFile(new URL('../data/catalog-compact.js',import.meta.url),serializePackedCatalog(catalog));
await import('./build-search-index.mjs');
const {buildUnifiedNavigation}=await import('./unified-navigation.mjs');
await buildUnifiedNavigation();
