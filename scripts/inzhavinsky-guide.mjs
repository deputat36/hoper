import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {guideText as escape} from '../collection-content.js';

const regionName = 'Тамбовская область';
const regionPath = '/territorii/tambovskaya-oblast/';
const areaName = 'Инжавинский муниципальный округ';
const guidePath = '/territorii/inzhavinskiy-okrug/';
const guideName = 'Путеводитель по Инжавинскому округу';
const routeIds = [
  'inzhavino-chicherin-places',
  'inzhavino-karay-saltykovo-heritage',
  'inzhavino-historical-places'
];
const accessLabels = {
  booking: 'По предварительной записи',
  schedule: 'По расписанию',
  restricted: 'Особые правила доступа',
  verify: 'Условия посещения уточняются',
  outdoor: 'На открытом воздухе'
};

export function districtGuidePath(region, area) {
  return region === regionName && area === areaName ? guidePath : null;
}

export function districtGuideLink(path) {
  return path ? '<a href="' + path + '">' + guideName + '</a>' : '';
}

export function districtRouteGuideLink(route) {
  return routeIds.includes(route.id) ? districtGuideLink(guidePath) : '';
}

export async function buildInzhavinskyGuide(catalog, groups) {
  const localities = groups.filter(group => districtGuidePath(group.region, group.area));
  if (!localities.length) throw Error('Missing localities for ' + areaName);
  const routes = routeIds.map(id => {
    const route = catalog.routes.find(row => row.id === id && row.published);
    if (!route) throw Error('Missing published district route ' + id);
    return route;
  });
  const template = await readFile(new URL('..' + regionPath + 'index.html', import.meta.url), 'utf8');
  const canonical = new URL(guidePath, template.match(/<link rel="canonical" href="([^"]+)">/)[1]).href;
  const title = 'Инжавинский округ: достопримечательности и маршруты | Прихопёрье';
  const description = 'Что посмотреть в Инжавино, Карауле, Карай-Салтыкове и Паревке. Места, музейные маршруты и условия посещения заповедника «Воронинский».';
  const breadcrumbs = [['Прихопёрье', '/'], [regionName, regionPath], [guideName, guidePath]];
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbs.map(([name, path], index) => ({
      '@type': 'ListItem', position: index + 1, name, item: new URL(path, canonical).href
    }))
  };
  const nav = '<nav class="breadcrumbs" aria-label="Путь по сайту"><ol>' +
    breadcrumbs.slice(0, -1).map(([name, path]) => '<li><a href="' + path + '">' + name + '</a></li>').join('') +
    '<li aria-current="page">' + guideName + '</li></ol></nav>';
  const list = (items) => '<ul class="guide-list">' + items.join('\n') + '</ul>';
  const card = (item, content) => '<li class="guide-list-item" style="--tone:var(--green)"><div><h3><a href="' + escape(item.path) + '">' +
    escape(item.name) + '</a></h3>' + content + '</div></li>';
  const routeCards = list(routes.map(route => card(route,
    '<p>' + escape(route.summary) + '</p><p>' + escape(route.visit) + '</p>'
  )));
  const placeGroups = localities.map(group =>
    '<details class="geo-locality"><summary><strong>' + escape(group.locality) + '</strong><span>' +
    group.places.length + '</span></summary><div class="geo-locality-body">' +
    list(group.places.map(place => card(place, '<p>' + escape(accessLabels[place.access]) + '</p>'))) + '</div></details>'
  ).join('\n');
  const body = `<main id="guide-content" class="guide wrap">${nav}
<div class="guide-heading">
<h1>${guideName}</h1>
<p class="guide-lead">Начните знакомство с округом с краеведческого музея в Инжавино. История усадеб связана с Караулом и Карай-Салтыковом, а маршруты вдоль Вороны ведёт заповедник. У музея и природных маршрутов уточняйте условия перед поездкой.</p>
<div class="guide-actions"><a class="button primary" href="#district-routes">Маршруты</a><a class="button outline" href="#district-places">Места по населённым пунктам</a></div>
</div>
<section class="guide-section" aria-labelledby="district-access">
<h2 id="district-access">Перед поездкой в заповедник</h2>
<p>Для усадьбы Петрово-Соловово и водяной мельницы действуют особые правила доступа. Согласуйте посещение с заповедником.</p>
<p>По сведениям на <time datetime="2026-12-01">1 декабря 2026 года</time>, пешеходная экскурсия «Линии леса» и водный маршрут «33 поворота» закрыты на зиму 2026–2027. Дату открытия уточняйте у заповедника.</p>
<p><a href="https://voroninsky.ru/travel/liniilesa/">«Линии леса» на сайте заповедника</a> · <a href="https://voroninsky.ru/33povorota/">«33 поворота» на сайте заповедника</a></p>
</section>
<section class="guide-section" aria-labelledby="district-routes">
<h2 id="district-routes">Маршруты по округу</h2>
<p>Длина и время приведены для всей экскурсии. Уточните место встречи и способ передвижения у <a href="https://tur-inzhavinskiy.ru/chto-posmotret/ekskursionnye-marshruty-123824.html">организатора</a>.</p>
${routeCards}</section>
<section class="guide-section" aria-labelledby="district-places">
<h2 id="district-places">Места по населённым пунктам</h2>
<div class="geo-localities">${placeGroups}</div>
</section>
</main>`;
  const html = template
    .replace(/<title>[^<]+<\/title>/, '<title>' + title + '</title>')
    .replace(/(<meta name="description" content=")[^"]+/, '$1' + description)
    .replace(/(<meta property="og:description" content=")[^"]+/, '$1' + description)
    .replace(/(<meta property="og:title" content=")[^"]+/, '$1' + title)
    .replace(/(<link rel="canonical" href=")[^"]+/, '$1' + canonical)
    .replace(/(<meta property="og:url" content=")[^"]+/, '$1' + canonical)
    .replace(/(<script type="application\/ld\+json">)[^<]+/, (_, open) => open + JSON.stringify(schema))
    .replace(/<main id="guide-content"[\s\S]*?<\/main>/, () => body);

  const destination = new URL('..' + guidePath, import.meta.url);
  await mkdir(destination, {recursive: true});
  await writeFile(new URL('index.html', destination), html);
  const sitemap = new URL('../sitemap.xml', import.meta.url);
  const xml = await readFile(sitemap, 'utf8');
  const regionUrl = '<loc>' + new URL(regionPath, canonical).href + '</loc></url>';
  const entry = '<url><loc>' + canonical + '</loc></url>';
  if (!xml.includes(regionUrl)) throw Error('Missing region URL in sitemap');
  if (!xml.includes(entry)) await writeFile(sitemap, xml.replace(regionUrl, regionUrl + entry));
}
