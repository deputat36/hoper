import { readdir, readFile, writeFile } from 'node:fs/promises';
import features from '../data/place-features.js';
import { guideDate, guideText, guideVideoLink, publicCollection } from '../collection-content.js';
import { trailEntries, patchTrailSection, patchRouteStopAccess } from './route-directory.mjs';
import { resolvePlaceProfileKey } from './place-types.mjs';
import { snapshotDate } from './place-insights-page.mjs';
import {buildLocalityPages} from './locality-guides.mjs';
import {buildGeographicDirectory} from './geographic-guides.mjs';
import {districtRouteGuideLink} from './inzhavinsky-guide.mjs';
import videoCatalog from '../data/videos.js';
import {buildAuthorPages} from './build-author-pages.mjs';
import {buildVideoLibrary} from './build-video-library.mjs';
import { renderVideoSection, validateVideoCatalog, publishedPlaceVideoCounts, videosFor } from '../vk-videos.js';
import { canNavigate } from '../trip.js';

const root = new URL('../', import.meta.url);
const fileUrl = path => new URL(path, root);
const stopNouns = { one: 'остановка', few: 'остановки', many: 'остановок', other: 'остановки' };
const plural = new Intl.PluralRules('ru-RU');

function replaceRegion(page, pattern, replacement, label) {
  if (!pattern.test(page)) throw new Error('Missing guide region: ' + label);
  return page.replace(pattern, () => replacement);
}

function withBreadcrumbs(html, name, directory, items) {
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (!canonical) throw new Error('Missing canonical for ' + name);
  const origin = new URL(canonical).origin;
  const trail = [{ name: 'Прихопёрье', item: origin + '/' }];
  if (directory) trail.push({ name: 'Подборки', item: origin + directory });
  trail.push({ name, item: canonical });
  const graph = [{
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((item, i) => ({ '@type': 'ListItem', position: i + 1, ...item })),
  }];
  if (items.length) graph.push({
    '@type': 'ItemList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem', position: i + 1, name: item.name, url: origin + item.path,
    })),
  });
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c');
  const block = '<!-- public-guide-schema:start -->\n<script type="application/ld+json">' + json +
    '</script>\n<!-- public-guide-schema:end -->\n';
  const pattern = /<!-- public-guide-schema:start -->[\s\S]*?<!-- public-guide-schema:end -->\n?/;
  return pattern.test(html) ? html.replace(pattern, () => block) : html.replace('</head>', () => block + '</head>');
}

function routeVisual(route, places) {
  const place = route.stops.map(id => places.get(id)).find(p => p?.cover?.thumb && p.cover.source && p.cover.licenseUrl);
  if (place) {
    const c = place.cover;
    return '<figure class="route-visual route-visual-photo"><img src="' + guideText(c.thumb) + '" alt="" width="' + c.thumbWidth +
      '" height="' + Math.round(c.thumbWidth * c.height / c.width) + '" loading="lazy" decoding="async"><figcaption>' +
      guideText(place.name) + ' · Фото ' + guideText(c.author) + ' · ' + guideText(c.year) +
      ' · <a href="' + guideText(c.source) + '" target="_blank" rel="noopener noreferrer">Оригинал</a> · <a href="' +
      guideText(c.licenseUrl) + '" target="_blank" rel="noopener noreferrer">' + guideText(c.license) +
      '</a> · Кадрирование и размер изменены</figcaption></figure>';
  }
  const count = route.stops.length;
  return '<div class="route-visual route-visual-scheme" aria-hidden="true"><div class="route-stop-dots">' +
    route.stops.map((_, i) => '<span>' + (i + 1) + '</span>').join('') +
    '</div><small>Остановки в плане · не карта</small></div>';
}

function routeCard(route, showIcon, places) {
  const count = route.stops.length;
  const points = route.navigationPoints;
  const described = route.sourceStopCount ?? count;
  const label = described + ' ' + stopNouns[plural.select(described)] + (described > count ? ' · ' + count + ' в плане' : '') + ' · ' +
    (points ? points + ' для навигатора' : 'точки для навигатора уточняются');
  const icon = showIcon ? '<svg class="icon" aria-hidden="true"><use href="#i-route"/></svg>' : '';
  return '<article class="route-card">' + routeVisual(route, places) + '<div class="route-label">' + icon +
    guideText(route.area) + '</div>' + (showIcon ? '' : '<p class="route-experience-status">'+(route.published===true?'Опубликованный маршрут':'План поездки · условия уточняются')+'</p>') + '<h3><a href="' + guideText(route.path) + '">' + guideText(route.name) +
    '</a></h3><p>' + guideText(route.summary) + '</p><p class="route-meta' + (points < 2 ? ' caution' : '') +
    '">' + label + '</p>'+guideVideoLink(route,videosFor('route',route.id,videoCatalog).length)+'</article>';
}

async function updateCollections(places, asOf) {
  const guides = await readdir(fileUrl('podborki/'), { withFileTypes: true });
  for (const directory of guides.filter(entry => entry.isDirectory())) {
    const path = fileUrl('podborki/' + directory.name + '/index.html');
    let page = await readFile(path, 'utf8');
    const id = page.match(/data-collection="([a-z-]+)"/)?.[1];
    if (!id) continue;
    const { entries, html } = publicCollection(places, id, { asOf });
    const summary = 'Редакционный снимок на <time datetime="' + asOf + '">' + guideDate(asOf) +
      '</time>. Перед визитом уточните условия.' + (entries.length ? '' : ' На эту дату нужна новая сверка.');
    page = replaceRegion(page, /<p id="collection-status" role="status">[\s\S]*?<\/p>/,
      '<p id="collection-status" role="status">' + summary + '</p>', id + ' date');
    page = replaceRegion(page, /<ul id="collection-results" class="guide-list">[\s\S]*?<\/ul>/,
      '<ul id="collection-results" class="guide-list">\n' + html + '\n</ul>', id + ' contents');
    const current = page.match(/<li aria-current="page">([^<]+)<\/li>/)?.[1];
    await writeFile(path, withBreadcrumbs(page, current ?? id, '/podborki/', entries));
  }
}

// Route publication describes provenance, not confirmation of road access.
export function patchRouteExperience(page, route, places) {
 const status=route.published===true?'Опубликованный маршрут':'План поездки · условия уточняются';
 const marker=/<!-- route-experience:start -->[\s\S]*?<!-- route-experience:end -->/;
 const heading=/<h1>[\s\S]*?<\/h1>/;
 const block='<!-- route-experience:start --><p class="route-experience-status">'+status+'</p><nav class="route-experience-nav" aria-label="Разделы маршрута"><a href="#route-preparation-h">Перед поездкой</a><a href="#stops-h">Остановки по порядку</a></nav><!-- route-experience:end -->';
 if(!heading.test(page))throw Error('Missing route heading '+route.id);
 page=marker.test(page)?page.replace(marker,()=>block):page.replace(heading,part=>part+block);
 page=page.replace(/(<aside class="guide-aside"><h2)(?: id="route-preparation-h")?(>Перед поездкой<\/h2>)/, '$1 id="route-preparation-h"$2');
 if(!page.includes('id="route-preparation-h"'))throw Error('Missing route preparation '+route.id);
 const section=/<section class="guide-section" aria-labelledby="stops-h">[\s\S]*?<\/section>/;
 const byPath=new Map(route.stops.map(id=>places.get(id)).filter(Boolean).map(p=>[p.path,p]));
 if(!section.test(page))throw Error('Missing route stops '+route.id);
 return page.replace(section,part=>part.replace(/<li class="guide-list-item"[\s\S]*?<\/li>/g,item=>{
  const clean=item.replace(/<!-- route-stop-photo:start -->[\s\S]*?<!-- route-stop-photo:end -->/g,'');
  const path=clean.match(/<h3><a href="([^"]+)"/)?.[1];
  const p=byPath.get(path),c=p?.cover;
  if(!c?.thumb||!c.source||!c.licenseUrl||!c.author)return clean;
  const photo='<!-- route-stop-photo:start --><figure class="route-stop-photo"><img src="'+guideText(c.thumb)+'" alt="'+guideText(c.alt??'')+'" width="'+c.thumbWidth+'" height="'+Math.round(c.thumbWidth*c.height/c.width)+'" loading="lazy" decoding="async"><figcaption>Фото '+guideText(c.author)+' · '+guideText(c.year)+' · <a href="'+guideText(c.source)+'" target="_blank" rel="noopener noreferrer">Оригинал</a> · <a href="'+guideText(c.licenseUrl)+'" target="_blank" rel="noopener noreferrer">'+guideText(c.license)+'</a> · Размер изменён</figcaption></figure><!-- route-stop-photo:end -->';
  return clean.replace(/<\/h3>/,part=>part+photo);
 }));
}

async function updateRoutes(catalog) {
  const home = fileUrl('index.html');
  const homePage = await readFile(home, 'utf8');
  const places = new Map(catalog.places.map(place => [place.id, place]));
  const featured = catalog.routes.slice(0, 3).map(route => routeCard(route, true, places)).join('\n');
  await writeFile(home, replaceRegion(homePage, /<!-- home-routes:start -->[\s\S]*?<!-- home-routes:end -->/,
    '<!-- home-routes:start -->\n' + featured + '\n<!-- home-routes:end -->', 'home routes'));

  const regions = Map.groupBy(catalog.routes, route => places.get(route.stops[0]).region);
  const routeGroups = [...regions].map(([region, routes], i) => (
    '<section class="guide-section" aria-labelledby="region-' + (i + 1) + '"><h2 id="region-' + (i + 1) +
    '">' + guideText(region) + '</h2><div class="routes-grid">\n' +
    routes.map(route => routeCard(route, false, places)).join('\n') + '\n</div></section>'
  )).join('\n');
  const path = fileUrl('marshruty/index.html');
  const page = replaceRegion(await readFile(path, 'utf8'), /<!-- route-cards:start -->[\s\S]*?<!-- route-cards:end -->/,
    '<!-- route-cards:start -->\n' + routeGroups + '\n<!-- route-cards:end -->', 'route directory');
  const trails = trailEntries(catalog, resolvePlaceProfileKey);
  await writeFile(path, withBreadcrumbs(patchTrailSection(page, trails), 'Маршруты', null, [...catalog.routes, ...trails]));
  for (const route of catalog.routes) {
    const detail = fileUrl(route.path.slice(1) + 'index.html');
    const current = await readFile(detail, 'utf8');
    let updated = current.replaceAll('/#routes"', '/marshruty/"');
    updated = patchRouteStopAccess(updated,route.stops.map(id=>places.get(id)));
    const videoSection = renderVideoSection('route',route.id,videoCatalog);
    const jumpMarker = /<!-- route-video-jump:start -->[\s\S]*?<!-- route-video-jump:end -->/;
    const jump = videoSection ? '<!-- route-video-jump:start --><div class="guide-actions"><a class="button outline" href="#videos-h">К видео по маршруту</a></div><!-- route-video-jump:end -->' : '';
    if (jumpMarker.test(updated)) updated = updated.replace(jumpMarker, () => jump);
    else if (jump) {
      const layout = /<\/div>(\s*<div class="guide-detail-grid">)/;
      if (!layout.test(updated)) throw new Error(route.id+': missing route heading for video link');
      updated = updated.replace(layout, (_, grid) => jump + '</div>' + grid);
    }
    const marker = /<!-- route-videos:start -->[\s\S]*?<!-- route-videos:end -->/;
    const replacement = '<!-- route-videos:start -->\n' + videoSection.replace('id="videos-h"', 'id="videos-h" tabindex="-1"') + '\n<!-- route-videos:end -->';
    const hasVideoMarker=marker.test(updated);
    if(videoSection||hasVideoMarker){
      if(!hasVideoMarker){
        const insertion = '<section class="guide-section" aria-labelledby="stops-h">';
        if(!updated.includes(insertion)) throw new Error(route.id+': missing route stops section for video insertion');
        updated=updated.replace(insertion,replacement+'\n'+insertion);
      }else updated=updated.replace(marker,()=>replacement);
      updated=updated.replace('src="/guide-actions.js"', 'src="/guide-actions.js?v=videos-1"')
        .replace('href="/guide.css"', 'href="/guide.css?v=videos-1"');
    }
    const districtLink = districtRouteGuideLink(route);
    const districtMarker = /<!-- route-district:start -->[\s\S]*?<!-- route-district:end -->/;
    const districtBlock = districtLink
      ? '<!-- route-district:start --><p class="geo-region-link">' + districtLink + '</p><!-- route-district:end -->'
      : '';
    if (districtMarker.test(updated)) updated = updated.replace(districtMarker, () => districtBlock);
    else if (districtBlock) updated = replaceRegion(updated, /<div class="guide-detail-grid">/,
      districtBlock + '\n<div class="guide-detail-grid">', route.id + ' district link');
    updated = patchRouteExperience(updated,route,places);
    if (updated !== current) await writeFile(detail, updated);
  }
}

export async function buildPublicGuides(catalog, sources, eventData) {
  validateVideoCatalog(videoCatalog,catalog.places,catalog.routes);
  const videoCounts=publishedPlaceVideoCounts(videoCatalog);
  const places = catalog.places
    .filter(place => place.category === 'stay' || Object.hasOwn(features.records, place.id))
    .map(place => {
      const { id, name, path, category, region, locality, distanceKm, precision, lodgingType } = place;
      return { id, name, path, category, region, locality, distanceKm, precision, lodgingType,
        ...(category === 'stay' || features.records[id]?.lodging_available ? { navigable: canNavigate(place) } : {}),
        ...(videoCounts.has(id) ? { videoCount: videoCounts.get(id) } : {}) };
    });
  const context = JSON.stringify({ places, lodgingTypes: catalog.lodgingTypes });
  await writeFile(fileUrl('data/public-place-context.js'), '// Generated public catalogue context.\nexport default ' + context + ';\n');

  await updateCollections(places, snapshotDate(sources));
  await updateRoutes(catalog);
  await buildLocalityPages(catalog,videoCatalog,eventData);
  await buildGeographicDirectory(catalog);
  await buildAuthorPages(catalog,videoCatalog);
  await buildVideoLibrary(catalog,videoCatalog);
}
