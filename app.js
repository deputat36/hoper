import catalog from './data/catalog-compact.js?v=compact-1';
import { navigationReferences } from './data/navigation-index.js?v=2';

import { validLocation, distanceBetween } from './map-location.js?v=provider-1';
import { encodeMapView, decodeMapView } from './map-share.js?v=1';
import { createMap } from './map.js?v=provider-1';
import { yandexClientConfig } from './map-provider-config.js?v=1';
import { bookmarkKey, canNavigate, createTrip, hasMapPoint, navigationLabel, placeMapUrl, readIds, readSharedTrip, routeInYandex, stopKey, roundTripKey } from './trip.js?v=storage-status-1';
import { proposeTripOrder } from './trip-optimize.js?v=provider-1';
import { createTripLibrary, libraryKey, tripModeKey } from './trip-library.js?v=module-unify-1';
import {tripEventKey} from './trip-events.js?v=session-status-1';
import {createEventPlanner} from './trip-event-planner.js?v=session-status-1';
import { createExpenses, expenseKey, expenseCategories, parseExpense, formatExpense } from './trip-expenses.js?v=module-unify-1';
import { buildPrintPlan } from './trip-print.js?v=module-unify-1';
import { recommendationHolds, safetyHoldWarning, visitReadiness } from './trip-readiness.js?v=2';
import { assessVisit } from './trip-schedule.js?v=module-unify-1';
import { createDayPlan, dayPlanKey } from './trip-days.js?v=2';
import { createTimeBudget, recommendations, durationSource, parseMinutes, formatMinutes, timeKey } from './trip-time.js?v=module-unify-1';
import { createTripView } from './trip-view.js?v=module-unify-1';
import { requestRoadPath, routeRequest } from './routing.js?v=module-unify-1';
import { nameRelevance, normalize, prepareSearch, queryTerms, searchPlaces } from './search.js?v=search-language-1';
import { availableFeatures, featureDefinitions, featureKeys, featureRequirements, matchesFeatures } from './features.js?v=insights-v1';
import { buildCollections } from './collections.js?v=insights-v1';
import journeyRelations from './data/journey-relations.js';
import {journeyRecommendations,journeyDistanceLabel} from './journey-recommendations.js?v=safety-127-1';
import { renderPlaceInsights } from './place-insights.js?v=feature-condition-1';
import videoCounts from './data/place-video-counts.js';
const placeVideoCounts=new Map(Object.entries(videoCounts));
let videoCatalogRequest,videoRendererRequest;
const loadVideoRenderer=()=>videoRendererRequest??=import('./vk-videos.js?v=video-catalog-1').catch(error=>{videoRendererRequest=null;throw error;});
const loadVideoCatalog=()=>videoCatalogRequest??=import('./data/videos.js?v=video-catalog-1').then(module=>module.default).catch(error=>{videoCatalogRequest=null;throw error;});

const $ = id => document.getElementById(id);
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const categories = {
  all: { label: 'Все места', icon: 'compass' },
  nature: { label: 'Природа', icon: 'nature' },
  museums: { label: 'Музеи', icon: 'museums' },
  history: { label: 'История', icon: 'history' },
  culture: { label: 'Культура', icon: 'culture' },
  leisure: { label: 'Досуг', icon: 'leisure' },
  stay: { label: 'Ночлег', icon: 'stay' }
};
const accessLabels = {
  outdoor: 'Под открытым небом', schedule: 'По расписанию', booking: 'По записи',
  restricted: 'Особый режим', verify: 'Доступ уточнить'
};
const regionOrder = ['Воронежская область', 'Тамбовская область', 'Саратовская область', 'Волгоградская область'];
const collator = new Intl.Collator('ru');
const kmFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
const pageSize = 12;
const filterDefaults = { region: '', locality: '', radius: '100', access: '', lodging: '', feature: '', navigable: false, 'has-photo': false, 'has-video': false };
const filterParams = { region: 'region', locality: 'town', radius: 'radius', access: 'access', lodging: 'lodging' };
const checkboxFilters = { navigable: 'nav', 'has-photo': 'photo', 'has-video': 'video' };
const appearance = new Map(catalog.featured.map((id, index) => [id, index]));

const state = { category: 'all', savedOnly: false, tripOnly: false, view: 'list', limit: pageSize };
const filterDialog = $('filter-dialog');
let appliedFilters = { ...filterDefaults };
let shownFilters;
let road = null;
let roadRun = 0;
const trip = createTrip(catalog.places, () => localStorage);
const tripLibrary=createTripLibrary(()=>localStorage);
function restoreTripMode(){try{$('trip-mode').value=localStorage.getItem(tripModeKey)==='pd'?'pd':'auto';}catch{}}
function persistTripMode(){try{localStorage.setItem(tripModeKey,$('trip-mode').value);return true;}catch{return false;}}
restoreTripMode();
let saved;
try {
  const ids = JSON.parse(localStorage.getItem(bookmarkKey) || '[]');
  saved = new Set(Array.isArray(ids) ? ids : []);
} catch {
  saved = new Set();
}
const placeById = new Map(catalog.places.map(place => [place.id, place]));
const routeById = new Map(catalog.routes.map(route => [route.id, route]));
for (const id of saved) if (!placeById.has(id)) saved.delete(id);

function html(value) {
  return String(value ?? '').replace(/[&<>"']/g, match => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[match]);
}

function plural(n, forms) {
  const teen = n % 100;
  const unit = n % 10;
  return forms[teen >= 11 && teen <= 14 ? 2 : unit === 1 ? 0 : unit >= 2 && unit <= 4 ? 1 : 2];
}

function distance(place) {
  if (!Number.isFinite(place.distanceKm)) return 'Расстояние не уточнено';
  if (place.locality === 'Борисоглебск' && place.precision === 'locality') return 'В городе';
  if (place.distanceKm < 1) return 'Менее 1 км';
  return (place.precision === 'locality' ? '≈ ' : '') + kmFormat.format(place.distanceKm) + ' км';
}

function detailUrl(kind, id) {
  const url = new URL(location.href);
  url.searchParams.delete('place');
  url.searchParams.delete('route');
  url.searchParams.set(kind, id);
  return url.pathname + url.search;
}

function localityKey(place) {
  const name = normalize(place.locality.replace(/^(г\.|р\.\s*п\.|с\.|д\.|п\.)\s*/u, ''));
  return [place.region, place.area, name].join('|');
}

const localities = new Map();
for (const place of catalog.places) {
  const id = localityKey(place);
  if (!localities.has(id)) localities.set(id, { id, name: place.locality, area: place.area, region: place.region, places: [] });
  localities.get(id).places.push(place);
}

function fillLocalities() {
  const select = $('locality');
  const previous = select.value;
  const region = $('region').value;
  select.replaceChildren(new Option('Все населённые пункты', ''));
  const groups = [...localities.values()].sort((a, b) => collator.compare(a.name, b.name) || collator.compare(a.area, b.area));
  for (const label of region ? [region] : regionOrder) {
    const column = document.createElement('optgroup');
    column.label = label;
    const items = groups.filter(group => group.region === label);
    for (const group of items) {
      const duplicate = items.some(other => other.name === group.name && other !== group);
      const name = duplicate ? group.name + ' · ' + group.area : group.name;
      column.append(new Option(name + ' · ' + group.places.length, group.id, false, group.id === previous));
    }
    if (column.children.length) select.append(column);
  }
}

function fillFeatureOptions(selected = '') {
  const field = $('feature-options');
  const places = catalog.places.filter(place => state.category === 'all' || place.category === state.category);
  const available = availableFeatures(places);
  const chosen = featureKeys(selected, state.category);
  // Preserve selected conditions with zero matches, including expired evidence.
  for (const key of chosen) {
    if (!available.some(item => item.key === key))
      available.push({ key, label: featureDefinitions[key].label, count: 0 });
  }
  field.innerHTML = available.map(item => '<label class="filter-check"><input type="checkbox" name="feature" value="' +
    html(item.key) + '"' + (chosen.includes(item.key) ? ' checked' : '') + '> <span>' +
    html(item.label) + ' (' + item.count + ')</span></label>').join('');
  $('feature-control').hidden = !available.length;
}

function readFeatureFields() {
  return featureKeys([...$('feature-options').querySelectorAll('input:checked')]
    .map(input => input.value).join(','), state.category).join(',');
}

function readFilterFields() {
  const selection = {};
  for (const id of Object.keys(filterParams)) selection[id] = $(id).value;
  for (const id of Object.keys(checkboxFilters)) selection[id] = $(id).checked;
  selection.feature = readFeatureFields();
  return selection;
}

function writeFilterFields(selection) {
  $('region').value = selection.region;
  fillLocalities();
  fillFeatureOptions(selection.feature);
  for (const id of Object.keys(filterParams)) $(id).value = selection[id];
  for (const id of Object.keys(checkboxFilters)) $(id).checked = selection[id];
}

function selectValue(id, value, fallback) {
  return [...$(id).options].some(option => option.value === value) ? value : fallback;
}

function readFilterUrl() {
  const params = new URLSearchParams(location.search);
  if (Object.hasOwn(categories, params.get('cat'))) state.category = params.get('cat');
  state.view = params.get('view') === 'map' ? 'map' : 'list';
  const nearby = placeById.get(params.get('near'));
  $('region').value = nearby?.region || selectValue('region', params.get('region'), filterDefaults.region);
  fillLocalities();
  fillFeatureOptions(params.get('feature') || '');
  for (const id of ['locality', 'radius', 'access', 'lodging']) {
    const value = id === 'locality' && nearby ? localityKey(nearby) : params.get(filterParams[id]);
    $(id).value = selectValue(id, value, filterDefaults[id]);
  }
  if (state.category !== 'stay') $('lodging').value = '';
  for (const [id, param] of Object.entries(checkboxFilters)) $(id).checked = params.get(param) === '1';
  appliedFilters = readFilterFields();
  $('query').value = (params.get('q') || '').slice(0, 120);
  $('sort').value = selectValue('sort', params.get('sort'), 'featured');
}

function filterUrl() {
  const url = new URL(location.href);
  url.searchParams.delete('mapview');
  url.searchParams.delete('near');
  url.searchParams.delete('map-place');
  for (const [key, value] of [
    ...Object.entries(filterParams).map(([id, param]) => [param, appliedFilters[id] === filterDefaults[id] ? '' : appliedFilters[id]]),
    ...Object.entries(checkboxFilters).map(([id, param]) => [param, appliedFilters[id] ? '1' : '']),
    ['feature', appliedFilters.feature],
    ['q', $('query').value.trim()],
    ['sort', $('sort').value === 'featured' ? '' : $('sort').value],
    ['cat', state.category === 'all' ? '' : state.category],
    ['view', state.view === 'map' && !state.tripOnly ? 'map' : '']
  ]) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  return url;
}

function syncFilterUrl() {
  const url = filterUrl();
  if (url.href === location.href) return;
  history.replaceState(history.state, '', url);
  $('catalog-share-fallback').hidden = true;
}

function tripButton(place, compact = false) {
  const chosen = trip.has(place.id);
  const label = chosen ? 'Убрать из маршрута' : 'Добавить в маршрут';
  return '<button class="' + (compact ? 'card-add' : 'button primary') + '" type="button" data-plan-toggle="' + place.id +
    '" aria-pressed="' + chosen + '" aria-label="' + label + '" title="' + label + '">' + icon('route') +
    (compact ? '' : '<span>' + (chosen ? 'В маршруте' : 'В маршрут') + '</span>') + '</button>';
}

function bookmark(place, className) {
  const marked = saved.has(place.id);
  return '<button class="' + className + '" type="button" data-save="' + place.id + '" aria-pressed="' + marked +
    '" aria-label="' + (marked ? 'Убрать из избранного' : 'Сохранить в избранное') + '" title="' +
    (marked ? 'Убрать из избранного' : 'Сохранить в избранное') + '">' +
    icon('bookmark') + (className.includes('button ') ? '<span>' + (marked ? 'Сохранено' : 'Сохранить') + '</span>' : '') + '</button>';
}

function linkPlace(place, label, className = '', accessibleName = '') {
  return '<a class="' + className + '" href="' + html(place.path || detailUrl('place', place.id)) + '"' +
    (accessibleName ? ' aria-label="' + html(accessibleName) + '"' : '') + '>' + label + '</a>';
}

function placeImage(place, loading = 'lazy') {
  const cover = place.cover;
  if (!cover) return '<span class="place-image-placeholder">' + icon(place.category) + '<span>Фото пока нет</span></span>';
  const src = loading === 'eager' ? cover.src : cover.thumb;
  return '<img src="' + html(src) + '" loading="' + loading + '" decoding="async" width="' + cover.width +
    '" height="' + cover.height + '" alt="' + html(cover.alt) + '">';
}

function photoCredit(cover, className) {
  if (!cover) return '';
  return '<div class="' + className + '">Фото ' + html(cover.author) +
    ' · <a href="' + html(cover.source) + '" title="' + html(cover.title) + '" target="_blank" rel="noopener noreferrer">Источник</a>' +
    ' · <a href="' + html(cover.licenseUrl) + '" target="_blank" rel="noopener noreferrer">' + html(cover.license) + '</a></div>';
}

function tinyCategory(place) {
  const label = catalog.lodgingTypes[place.lodgingType] || categories[place.category].label;
  return '<div class="card-category">' + icon(place.category) + html(label) + '</div>';
}

function addressLine(place) {
  return '<div class="card-address">' + icon('pin') + '<span>' + html(place.locality) + ' · ' + html(distance(place)) + '</span></div>';
}

function positionTag(place) {
  const style = canNavigate(place) ? 'ready' : 'caution';
  return '<span class="position-tag ' + style + '">' + navigationLabel(place) + '</span>';
}

function placeVideoLink(place) {
  const count=placeVideoCounts.get(place.id)||0;
  if(!count)return '';
  const label=count===1?'Смотреть видео':'Видео: '+count;
  return '<a class="place-video-link" href="'+html((place.path||detailUrl('place',place.id))+'#videos-h')+'" aria-label="'+html(label+' — '+place.name)+'">'+
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/></svg><span>'+html(label)+'</span></a>';
}

function card(place) {
  return '<article class="place-card" style="--tone:var(--' + place.category + ')">' +
    '<div class="card-media' + (place.cover ? '' : ' no-photo') + '">' + linkPlace(place, placeImage(place), 'card-media-link', 'Открыть место: ' + place.name) +
    '<span class="card-photo-caption">' + (place.cover ? 'Фото' : 'Без фото') + '</span><div class="card-tools">' +
    tripButton(place, true) + bookmark(place, 'card-bookmark') + '</div></div>' + photoCredit(place.cover, 'card-photo-credit') +
    '<div class="card-body">' + tinyCategory(place) + '<h3>' + linkPlace(place, html(place.name)) + '</h3>' + addressLine(place) + positionTag(place) + placeVideoLink(place) +
    '<p>' + html(place.lead || place.intro) + '</p><div class="card-bottom"><span class="access-label" data-kind="' + place.access + '">' +
    html(accessLabels[place.access]) + '</span>' + linkPlace(place, 'Подробнее ' + icon('arrow'), 'card-open') + '</div>' +
    (hasMapPoint(place) ? '<button class="card-map-link" type="button" data-focus-map="'+html(place.id)+'">'+icon('map')+'<span>Показать на карте</span></button>' : '') + '</div></article>';
}

function external(url, label, className = '') {
  return '<a class="' + className + '" href="' + html(url) + '" target="_blank" rel="noopener noreferrer">' + html(label) + ' ' + icon('external') + '</a>';
}

function sourcesList(sources) {
  return '<ul>' + sources.map(source => '<li>' + external(source.url, source.label) + '</li>').join('') + '</ul>';
}

function placeDetail(place) {
  const mapLabel = canNavigate(place) ? 'Точка в Яндекс Картах'
    : place.access === 'restricted' || place.nav === false ? 'Населённый пункт на карте' : 'Найти в Яндекс Картах';
  const mapButton = recommendationHolds.has(place.id) ? '' : external(placeMapUrl(place), mapLabel, 'button outline');
  const official = place.official ? external(place.official, 'Ресурс площадки', 'button outline') : '';
  const positionNote = !hasMapPoint(place) ? 'Точка на карте ещё не уточнена.' : place.precision === 'place'
    ? 'Метка объекта или точки с опубликованными координатами.'
    : 'Метка и расстояние относятся к населённому пункту.';
  const related = catalog.routes.filter(route => route.stops.includes(place.id)).slice(0, 4);
  const relatedRoutes = related.length ? '<h3>Идеи для поездки</h3><ul>' + related.map(route =>
    '<li><a href="' + html(route.path || detailUrl('route', route.id)) + '" data-route="' + route.id + '">' + html(route.name) + '</a></li>').join('') + '</ul>' : '';
  const {sights,conditionalSights,lodging,conditionalLodging} = journeyRecommendations(place,catalog,{relations:journeyRelations});
  const sightList=entries=>'<ul class="nearby-places">' + entries.map(entry =>
    '<li>' + icon(entry.place.category) + '<div>' + linkPlace(entry.place,html(entry.place.name)) +
    '<p class="trip-note">' + html(journeyDistanceLabel(entry)) + '</p></div></li>').join('') + '</ul>';
  const nearby = (sights.length||conditionalSights.length) ? '<h3>Что посмотреть рядом</h3>' +
    (sights.length?sightList(sights):'') +
    (conditionalSights.length?'<h4>Условия посещения уточняются</h4><p>Перед поездкой подтвердите возможность посещения.</p>'+sightList(conditionalSights):'') : '';
  const lodgingBlock = (lodging.length||conditionalLodging.length) ? '<h3>Где остановиться</h3>' +
    (lodging.length?lodgingList(lodging):'') +
    (conditionalLodging.length?'<h4>Условия проживания уточняются</h4><p>Перед поездкой подтвердите возможность проживания у владельца.</p>'+lodgingList(conditionalLodging):'') : '';
  return '<div class="detail-img' + (place.cover ? '' : ' no-photo') + '">' + placeImage(place, 'eager') + '<span class="card-photo-caption">' +
    (place.cover ? 'Фото' : 'Без фото') + '</span></div>' + photoCredit(place.cover, 'detail-photo-credit') +
    '<article class="detail-main" style="--tone:var(--' + place.category + ')">' + tinyCategory(place) +
    '<h2 id="detail-title">' + html(place.name) + '</h2><div class="card-address">' + icon('pin') +
    '<span>' + html([place.locality, place.area, place.region].filter((val, i, vals) => vals.indexOf(val) === i).join(' · ')) +
    ' · ' + html(distance(place)) + '</span></div><p class="detail-intro">' + html(place.lead || place.intro) + '</p>' +
    visitHoldNote(place) +
    '<div class="detail-actions">' + linkPlace(place, 'Полное описание ' + icon('arrow'), 'button primary') +
    tripButton(place) + mapButton + official + navigationPointLink(place) + bookmark(place, 'button outline') +
    '<button class="button outline" type="button" data-share>' + icon('share') + ' <span>Ссылка</span></button></div>' +
    '<h3>На что обратить внимание</h3><p>' + html(place.see) + '</p>' +
    '<h3>Как посетить</h3><p><span class="access-label" data-kind="' + place.access + '">' + html(accessLabels[place.access]) + '</span> ' + positionTag(place) + '</p>' +
    '<p style="margin-top:7px">' + html([place.address, place.visit].filter(Boolean).join('. ')) + '</p>' +
    renderPlaceInsights(place, { mode: 'detail' }) +
    '<div data-detail-videos></div>' +
    '<h3>Источники</h3><div id="legacy-place-sources"><a href="' + html(place.path + '#sources-h') + '">Источники на странице места</a></div>' +
    nearby + lodgingBlock + relatedRoutes +
    '<p class="detail-footnote">' + html([place.locationNote, positionNote].filter(Boolean).join(' ')) + ' Расстояние по прямой от Борисоглебска.</p></article>';
}

function routeDetail(route) {
  const links = route.stops.map((id, index) => '<li><span class="stop-number">' + (index + 1) + '</span>' +
    linkPlace(placeById.get(id), html(placeById.get(id).name)) + '</li>').join('');
  return '<article class="detail-main"><div class="route-label">' + icon('route') + html(route.area) + '</div>' +
    '<h2 id="detail-title">' + html(route.name) + '</h2><p class="detail-intro">' + html(route.summary) + '</p>' +
    '<div data-detail-videos></div>' +
    '<h3>' + (route.published ? 'Точки ориентирования' : 'Остановки') + '</h3>' +
    ((route.sourceStopCount ?? route.stops.length) > route.stops.length ? '<p class="detail-footnote">В официальном описании: ' + route.sourceStopCount + '. В план можно добавить: ' + route.stops.length + '. Остальные остановки указаны на странице маршрута.</p>' : '') +
    '<ol class="route-stops">' + links + '</ol>' +
    '<h3>Перед поездкой</h3><p>' + html(route.visit) + '</p>' +
    (route.sources.length ? '<h3>Источники</h3>' + sourcesList(route.sources) : '') +
    '<div class="detail-actions"><button class="button primary" type="button" data-add-idea="' + route.id + '">' + icon('plus') +
    '<span>Добавить остановки</span></button><button class="button outline" type="button" data-open-planner>' + icon('route') +
    ' Мой маршрут</button><a class="button outline" href="' + html(route.path || detailUrl('route', route.id)) + '">Страница маршрута</a>' +
    '<button class="button outline" type="button" data-share>' + icon('share') + ' <span>Ссылка</span></button></div>' +
    '<p class="detail-footnote">' + (route.published ? 'Описание опубликованного маршрута доступно у организатора.' : 'Редакционная идея. Время в дороге и вход на каждую площадку планируйте отдельно.') + '</p></article>';
}

function navigationPointLink(place){
  return Object.hasOwn(navigationReferences,place.id)?'<a href="'+html(place.path+'#navigation-points-h')+'" class="place-navigation-link">Ориентиры и подъезд</a>':'';
}
function visitHoldNote(place) {
  return recommendationHolds.has(place.id) ? '<p class="trip-schedule-warning" data-visit-hold>' + html(safetyHoldWarning) + '</p>' : '';
}
function mapPlacePreview(place) {
  const points = navigationReferences[place.id] ?? [];
  const accessDetails = points.length > 1 ? '<details class="map-preview-access-points"><summary>Ориентиры и подъезд ('+points.length+')</summary><ul>'+
    points.map(point=>'<li><a href="'+html(place.path+'#'+point.id)+'"><small>'+html(point.kind)+'</small>'+html(point.name)+'</a></li>').join('')+
    '</ul></details>' : '';
  return '<div class="map-preview-content">'+
    (place.cover ? '<div class="map-preview-photo">'+placeImage(place)+photoCredit(place.cover,'map-preview-credit')+'</div>' : '')+
    tinyCategory(place)+'<h3>'+linkPlace(place,html(place.name))+'</h3>'+
    addressLine(place)+positionTag(place)+placeVideoLink(place)+
    '<p class="map-preview-copy">'+html(place.lead||place.intro)+'</p>'+
    '<p class="map-preview-access">'+html(accessLabels[place.access])+'</p>'+visitHoldNote(place)+
    '<div class="map-preview-actions">'+bookmark(place,'button outline')+tripButton(place)+'</div>'+
    '<div class="map-preview-links"><button class="text-button" type="button" data-open-planner data-map-plan-link'+(trip.places().length?'':' hidden')+'>Открыть маршрут</button>'+linkPlace(place,'Подробнее '+icon('arrow'))+(accessDetails?'':navigationPointLink(place))+
    (canNavigate(place) ? '<a href="'+html(placeMapUrl(place))+'" target="_blank" rel="noopener noreferrer">Яндекс Карты '+icon('external')+'</a>' : '')+
    '</div>'+accessDetails+'</div>';
}

// Map state is local to this navigation entry, not part of a shareable search URL.
let locationSession=false, locationRequest=0;
const mapHistoryKey = () => location.pathname + location.search;
const initialMapParams = new URLSearchParams(location.search);
const incomingMapView = decodeMapView(initialMapParams.get('mapview'));
const incomingMapPlace = initialMapParams.get('map-place');
function rememberMap(snapshot) {
  if (locationSession || state.view !== 'map' || state.tripOnly || state.savedOnly) return;
  try { history.replaceState({...history.state,prikhoperyeMap:{key:mapHistoryKey(),snapshot}},'',location.href); } catch {}
}
function restoreMapHistory() {
  if (locationSession || state.view !== 'map' || state.tripOnly || state.savedOnly) return;
  const savedMap=history.state?.prikhoperyeMap;
  if (savedMap?.key!==mapHistoryKey() || !map.restore(savedMap.snapshot)) return;
  syncMapLayerButtons(map.snapshot());
}
function syncMapLayerButtons(snapshot) {
  const yandex=snapshot.showBasemap&&snapshot.provider==='yandex-tiles';
  $('layer-roads').setAttribute('aria-pressed',String(snapshot.showBasemap&&!yandex));
  $('layer-yandex').setAttribute('aria-pressed',String(yandex));
  $('layer-scheme').setAttribute('aria-pressed',String(!snapshot.showBasemap));
  $('map-osm-correction').hidden=yandex;
}

const map = createMap({
  canvas: $('map-canvas'), tiles: $('map-tiles'), pins: $('map-pins'), out: $('map-items'), preview: $('map-preview'), renderPreview: mapPlacePreview,
  areaToggle: $('map-area-toggle'), areaList: $('map-area-list'), areaStatus: $('map-area-status'),
  areaResults: $('map-area-results'), areaClose: $('map-area-close'),
  legendToggle: $('map-legend-toggle'), legend: $('map-legend'), legendOptions: $('map-legend-options'),
  legendClose: $('map-legend-close'), categories,
  nearbyToggle: $('map-nearby-toggle'), nearbyList: $('map-nearby-list'), nearbyResults: $('map-nearby-results'),
  nearbyStatus: $('map-nearby-status'), nearbyClose: $('map-nearby-close'),
  nearbyRadius: $('map-nearby-radius'), nearbyMore: $('map-nearby-more'),
  attribution: $('map-attribution'), yandexAttribution: $('map-yandex-attribution'),
  yandexKey: yandexClientConfig.enabled === true ? yandexClientConfig.key : '',
  status: $('map-layer-status'), center: catalog.center,
  placeLink: place => linkPlace(place, html(place.name)), escape: html, icon, onViewChange: rememberMap
});
function lodgingList(entries){
  return '<ul class="nearby-places">' + entries.map(entry => '<li><div>' +
    linkPlace(entry.place,html(entry.place.name)) +
    '<p class="trip-note">' + html(journeyDistanceLabel(entry)) +
    (entry.place.category==='stay'?'':' · Отдых с возможностью ночлега') + '</p></div></li>').join('') + '</ul>';
}

function renderTripLodging(stops){
  const options=$('trip-lodging');
  const last=stops.at(-1);
  const {lodging,conditionalLodging}=last?journeyRecommendations(last,catalog,{relations:journeyRelations,exclude:stops.map(place=>place.id)}):{lodging:[],conditionalLodging:[]};
  const hasEntries=lodging.length||conditionalLodging.length;
  options.hidden=!hasEntries;
  if(!hasEntries)options.open=false;
  $('trip-lodging-list').innerHTML=(lodging.length?lodgingList(lodging):'')+
    (conditionalLodging.length?'<h3>Условия проживания уточняются</h3><p>Перед поездкой подтвердите возможность проживания у владельца.</p>'+lodgingList(conditionalLodging):'');
}
window.addEventListener('pageshow',()=>renderTripLodging(trip.places()));
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)renderTripLodging(trip.places());
});

const tripView = createTripView({
  trip, icon, escape: html, linkPlace,
  onChange: refreshItinerary,
  onMap: openItinerary,
  onBuild: buildRoad,
  onMode: refreshItinerary,
  onRender: renderTripLodging,
  eventText:()=>eventPlanner.copyText()
});

const prepared = new Map();

function searchEntry(place) {
  if (!prepared.has(place.id)) {
    prepared.set(place.id, prepareSearch(place, categories[place.category].label));
  }
  return prepared.get(place.id);
}

function filtered(selection = appliedFilters) {
  if (state.tripOnly) return { results: trip.places(), approximate: false };
  const { region, locality, radius, access, lodging, feature, navigable, 'has-photo': hasPhoto, 'has-video': hasVideo } = selection;
  const maxDistance = Number(radius);
  const requiredFeatures = featureRequirements(feature, state.category);
  let results = catalog.places.filter(place =>
    (state.category === 'all' || place.category === state.category) &&
    (!state.savedOnly || saved.has(place.id)) &&
    (!region || region === place.region) &&
    (!locality || locality === localityKey(place)) &&
    (Number.isFinite(place.distanceKm) ? place.distanceKm <= maxDistance : radius === filterDefaults.radius) &&
    (!access || access === place.access) &&
    (!lodging || lodging === place.lodgingType) &&
    matchesFeatures(place, requiredFeatures) &&
    (!navigable || canNavigate(place)) &&
    (!hasPhoto || place.cover) &&
    (!hasVideo || placeVideoCounts.has(place.id)));
  const terms = queryTerms($('query').value);
  const relevance = new Map();
  let approximate = false;
  if (terms.length) {
    const search = searchPlaces(results.map(searchEntry), terms);
    approximate = search.approximate;
    results = search.matches.map(entry => {
      relevance.set(entry.place.id, nameRelevance(entry, terms));
      return entry.place;
    });
  }
  const byName = (a, b) => collator.compare(a.name, b.name);
  const byDistance = (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || byName(a, b);
  const sort = $('sort').value;
  if (sort === 'name') results.sort(byName);
  else if (sort === 'nearest') results.sort(byDistance);
  else {
    results.sort((a, b) => (relevance.get(b.id) ?? 0) - (relevance.get(a.id) ?? 0) ||
      (appearance.get(a.id) ?? 1000) - (appearance.get(b.id) ?? 1000) || byDistance(a, b));
  }
  return { results, approximate };
}

function updateSaved() {
  $('saved-count').hidden = !saved.size;
  $('saved-count').textContent = saved.size;
  $('saved-nav').setAttribute('aria-pressed', String(state.savedOnly));
  document.querySelectorAll('[data-save]').forEach(button => {
    const marked = saved.has(button.dataset.save);
    button.setAttribute('aria-pressed', String(marked));
    button.setAttribute('aria-label', marked ? 'Убрать из избранного' : 'Сохранить в избранное');
    button.title = button.getAttribute('aria-label');
    const label = button.querySelector('span');
    if (label) label.textContent = marked ? 'Сохранено' : 'Сохранить';
  });
}

function activeFilterLabels() {
  const { region, locality, radius, access, lodging, feature, navigable, 'has-photo': hasPhoto, 'has-video': hasVideo } = appliedFilters;
  return [
    ['region', region],
    ['locality', localities.get(locality)?.name],
    ['radius', radius === filterDefaults.radius ? '' : 'До ' + radius + ' км'],
    ['access', accessLabels[access]],
    ['lodging', catalog.lodgingTypes[lodging]],
    ...featureKeys(feature, state.category).map(key => ['feature:' + key, featureDefinitions[key].label]),
    ['navigable', navigable ? 'Точка для навигатора' : ''],
    ['has-photo', hasPhoto ? 'С фото' : ''],
    ['has-video', hasVideo ? 'С видео' : '']
  ].filter(([, label]) => label);
}

function renderFilters(listMode) {
  $('compare-catalog').hidden = state.category !== 'stay' || state.tripOnly || state.savedOnly;
  const labels = activeFilterLabels();
  $('video-filter-control').hidden = !placeVideoCounts.size && !appliedFilters['has-video'];
  const query = $('query').value.trim();
  const hasChoices = Boolean(labels.length || query || state.category !== 'all' || $('sort').value !== 'featured');
  $('catalog-search').hidden = state.tripOnly;
  $('open-filters').hidden = state.tripOnly;
  $('clear-query').hidden = !$('query').value;
  const categoryBar = $('category-options');
  categoryBar.hidden = state.tripOnly;
  const previous = categoryBar.querySelector('[aria-pressed="true"]');
  const selected = categoryBar.querySelector('[data-category="' + state.category + '"]');
  if (previous !== selected) {
    previous?.setAttribute('aria-pressed', 'false');
    selected.setAttribute('aria-pressed', 'true');
    if (categoryBar.scrollWidth > categoryBar.clientWidth) {
      const strip = categoryBar.getBoundingClientRect();
      const chip = selected.getBoundingClientRect();
      categoryBar.scrollLeft += Math.min(0, chip.left - strip.left - 4) + Math.max(0, chip.right - strip.right + 4);
    }
  }
  $('catalog-applied').hidden = state.tripOnly || !labels.length;
  $('filter-count').textContent = labels.length;
  $('filter-count').hidden = !labels.length;
  $('open-filters').setAttribute('aria-label', labels.length ? 'Фильтры, выбрано ' + labels.length : 'Фильтры');
  $('catalog-share').hidden = state.savedOnly || state.tripOnly || (!hasChoices && listMode);
  $('sort-control').hidden = !listMode || state.tripOnly;
  if (shownFilters === appliedFilters) return;
  shownFilters = appliedFilters;
  $('applied-filters').innerHTML = labels.map(([id, label]) =>
    '<button class="filter-chip" type="button" data-remove-filter="' + id + '" aria-label="Убрать фильтр: ' + html(label) + '">' +
    '<span>' + html(label) + '</span>' + icon('close') + '</button>').join('');
}

function updateFilterPreview() {
  const selection = readFilterFields();
  $('video-filter-control').hidden = !placeVideoCounts.size && !selection['has-video'];
  const count = filtered(selection).results.length;
  const label = count + ' ' + plural(count, ['место', 'места', 'мест']);
  $('filter-preview').textContent = count ? 'Подходит ' + label : 'С этими условиями ничего не найдено.';
  $('filter-preview').classList.toggle('sr-only', count > 0);
  $('apply-filters').textContent = count ? 'Показать ' + label : 'Нет подходящих мест';
  $('apply-filters').disabled = count === 0;
  $('reset-filter-draft').disabled = Object.keys(filterDefaults).every(id => selection[id] === filterDefaults[id]);
}

function render() {
  const { results, approximate } = filtered();
  const listMode = state.view === 'list';
  const count = results.length;
  const visible = Math.min(count, state.limit);
  const noun = plural(count, state.tripOnly ? ['остановка', 'остановки', 'остановок'] : ['место', 'места', 'мест']);
  $('catalog-title').textContent = state.tripOnly ? 'Остановки маршрута' : state.savedOnly ? 'Избранное' : 'Каталог мест';
  renderFilters(listMode);
  $('exit-itinerary').hidden = !state.tripOnly && !state.savedOnly;
  $('list-view').setAttribute('aria-pressed', String(listMode));
  $('map-view').setAttribute('aria-pressed', String(!listMode));
  const status = approximate ? 'Похожие по названию · ' + count + ' ' + noun : count + ' ' + noun;
  if ($('result-status').textContent !== status) $('result-status').textContent = status;
  $('empty-state').hidden = !!count;
  $('empty-title').textContent = state.savedOnly && !saved.size ? 'Избранное пока пусто' : 'Места не найдены';
  $('empty-copy').textContent = state.savedOnly && !saved.size
    ? 'Нажмите на закладку возле понравившейся карточки.'
    : appliedFilters.feature ? 'Нет мест, для которых подтверждены все выбранные условия. Уберите один фильтр или расширьте область поиска: неизвестные характеристики не учитываются.'
      : appliedFilters['has-video'] ? 'Нет мест с опубликованными видео при выбранных условиях. Снимите фильтр или измените поиск.' : 'Проверьте запрос или снимите часть условий.';
  $('empty-reset').hidden = state.tripOnly || (state.savedOnly && !saved.size);
  syncFilterUrl();
  $('card-grid').hidden = !listMode || !count;
  $('card-grid').innerHTML = listMode ? results.slice(0, visible).map(card).join('') : '';
  if(listMode || !count) setMapFullscreen(false,false);
  $('map-panel').hidden = listMode || !count;
  $('map-share-view').hidden = state.tripOnly || state.savedOnly;
  if(listMode || state.tripOnly || state.savedOnly || !count) {closeMapShare();clearVisitorLocation();}
  $('map-locate').hidden=state.tripOnly||state.savedOnly;
  $('pagination').hidden = !listMode || count <= state.limit;
  if (!listMode && count) {
    $('map-note-copy').textContent = state.tripOnly
      ? 'Номера показывают порядок остановок. Пунктирная рамка означает ориентир по населённому пункту.'
      : 'Число на метке означает несколько мест рядом. Пунктирная рамка означает ориентир по населённому пункту. Кольца показывают расстояние по прямой.';
    const withoutPoints = results.filter(place => !hasMapPoint(place)).length;
    if (withoutPoints) $('map-note-copy').textContent += ' Без метки на карте: ' + withoutPoints + '. Карточки доступны в списке.';
    map.draw(results, {
      itinerary: state.tripOnly, focus: state.tripOnly || !!appliedFilters.locality,
      roadPoints: state.tripOnly ? road?.points : undefined
    });
  }
  renderRoadStatus();
  if (filterDialog.open) updateFilterPreview();
  updateSaved();
  tripView.updateButtons();
}

function clearSearchAndFilters() {
  appliedFilters = { ...filterDefaults };
  $('query').value = '';
  $('sort').value = 'featured';
  state.category = 'all';
}

function clearFilters() {
  clearSearchAndFilters();
  state.savedOnly = false;
  state.tripOnly = false;
  state.limit = pageSize;
  resetRoad();
}

function refreshCatalog() {
  clearVisitorLocation();
  state.limit = pageSize;
  map.reset(false);
  render();
  rememberMap(map.snapshot());
}

function resetFilters() {
  clearSearchAndFilters();
  refreshCatalog();
  $('query').focus({ preventScroll: true });
}

function updateIdeaButton() {
  const button = detail.querySelector('[data-add-idea]');
  if (!button) return;
  const route = routeById.get(button.dataset.addIdea);
  button.disabled = route.stops.every(id => trip.has(id));
  button.querySelector('span').textContent = button.disabled ? 'Остановки добавлены' : 'Добавить остановки';
}

function refreshItinerary() {
  const modeStored = persistTripMode();
  $('trip-storage-warning').hidden = modeStored && trip.draftIsStored();
  renderEndpointControls();
  resetRoad();
  renderTimeSummary();
  if(timeDialog.open)renderTimeStops();
  if (!state.tripOnly) return;
  if (!trip.places().length) clearFilters();
  render();
}

function resetRoad() {
  road = null;
  roadRun += 1;
}

function openItinerary() {
  clearFilters();
  state.tripOnly = true;
  showView('map', true);
}

function roadCaption() {
  if (road?.points) {
    return (road.mode === 'pd' ? 'Пешком' : 'На машине') + ' · ' + kmFormat.format(road.km) +
      ' км · около ' + road.minutes + ' мин без остановок';
  }
  switch (road?.issue) {
    case 'loading': return 'Строим маршрут по дорогам…';
    case 'few': return trip.isRoundTrip()&&!canNavigate(trip.places()[0])?'Для возвращения нужна точная навигационная точка старта.':'Для расчёта нужны две разные точки, доступные для навигации.';
    case 'many': return 'Разбейте план на части до ' + road.maxStops + ' точек или откройте остановки в Яндекс Картах.';
    case 'missing': return 'В дорожной сети не найден путь через все точки. Проверьте подходы к остановкам в Яндекс Картах.';
    case 'busy': return 'Расчёт уже запущен. Попробуйте ещё раз через несколько секунд.';
    case 'unavailable': return 'Сервис расчёта временно недоступен. Остановки можно открыть в Яндекс Картах.';
    default: return trip.isRoundTrip()?'Круговой маршрут: возвращение к первой остановке.':'На карте показаны остановки в порядке поездки.';
  }
}

// Edit the existing trip, not a second map-specific list.
// Keep proposals separate from the trip until the visitor confirms.
const optimizeDialog=$('trip-optimize-dialog');
let pendingOptimization=null;
// Personal estimates are stored independently from public editorial facts.
const expenses=createExpenses(()=>localStorage);
const expenseDialog=$('trip-expense-dialog');
function expenseLabel(row){
  return row.kind==='free'?'Бесплатно по источнику':formatExpense(row.amount)+(row.kind==='custom'?' · ваша оценка':'');
}
function renderExpenseSummary(){
  const result=expenses.summary(trip.places());
  for(const id of ['trip-expense-summary','map-trip-expense-summary']){
    $(id).hidden=!result.count;
    $(id).textContent=result.count?'Учтённые расходы: '+formatExpense(result.total):'';
  }
  $('trip-expense-total').textContent=result.count?'Учтённые расходы: '+formatExpense(result.total):'Суммы не указаны.';
}
function renderExpenseFields(){
  if(!expenseDialog.open)return;
  const input=(key,kind,amount,label)=>'<input type="text" inputmode="decimal" maxlength="12" placeholder="Не указано" aria-label="'+html(label)+'" data-expense-'+kind+'="'+html(key)+'" value="'+(amount===null?'':html(String(amount/100)))+'">';
  $('trip-expense-stops').innerHTML=trip.places().map(p=>{
    const v=expenses.visit(p.id);
    return '<div class="trip-expense-row"><div><strong>'+html(p.name)+'</strong><small>'+linkPlace(p,'Условия посещения')+(v.kind==='free'?' · Бесплатный вход по источнику':v.kind==='unknown'?' · Сумма не указана':' · Ваша оценка')+'</small></div>'+input(p.id,'stop',v.amount,'Расходы: '+p.name)+'<button class="button outline" type="button" data-expense-reset="'+html(p.id)+'">Сбросить</button></div>';
  }).join('');
  $('trip-expense-extras').innerHTML=Object.entries(expenseCategories).map(([key,label])=>'<div class="trip-expense-row"><span>'+html(label)+'</span>'+input(key,'extra',expenses.extra(key),label)+'</div>').join('');
  renderExpenseSummary();
}
function openExpenses(){
  if(!trip.places().length)return;
  if(!expenseDialog.open)expenseDialog.showModal();
  renderExpenseFields();
}
$('trip-expense-open').addEventListener('click',openExpenses);
$('map-trip-expense-open').addEventListener('click',openExpenses);
$('trip-expense-close').addEventListener('click',()=>expenseDialog.close());
expenseDialog.addEventListener('change',event=>{
  const field=event.target;
  const stop=field.dataset.expenseStop,extra=field.dataset.expenseExtra;
  if(!stop&&!extra)return;
  const previous=stop?expenses.visit(stop).amount:expenses.extra(extra);
  const raw=field.value.trim(),amount=raw===''?null:parseExpense(raw);
  if(raw!==''&&amount===null){field.value=previous===null?'':String(previous/100);notify('Введите неотрицательную сумму в рублях, не более двух знаков после запятой.');return;}
  if(!(stop?expenses.setVisit(stop,amount):expenses.setExtra(extra,amount))){
    field.value=previous===null?'':String(previous/100);notify('Не удалось сохранить сумму в браузере.');return;
  }
  field.value=amount===null?'':String(amount/100);
  if(stop){
    const p=placeById.get(stop);
    field.closest('.trip-expense-row').querySelector('small').innerHTML=linkPlace(p,'Условия посещения')+(amount===null?' · Сумма не указана':' · Ваша оценка');
  }
  renderExpenseSummary();renderPrintPlan();
});
expenseDialog.addEventListener('click',event=>{
  const btn=event.target.closest('[data-expense-reset]');if(!btn)return;
  const id=btn.dataset.expenseReset;
  if(!expenses.resetVisit(id)){notify('Не удалось сохранить изменение.');return;}
  renderExpenseFields();renderPrintPlan();
  expenseDialog.querySelector('[data-expense-reset="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
});
const timeBudget=createTimeBudget(()=>localStorage);
const timeDialog=$('trip-time-dialog');
const dayPlan=createDayPlan(()=>localStorage);
const eventPlanner=createEventPlanner({catalog,days:currentDays,visit:id=>timeBudget.visit(id),onVenue:id=>{trip.add([id]);updateTrip();},onChange:()=>renderPrintPlan(),onLoaded:()=>renderPrintPlan()});
const daysDialog=$('trip-days-dialog');
function currentDays(){
  return dayPlan.days(trip.places(),id=>timeBudget.visit(id),{mode:$('trip-mode').value,round:trip.isRoundTrip()});
}
function scheduleFor(p,d){
  return assessVisit(p,{date:d?.date||'',arrival:d?.arrivals?.[p.id]||'',minutes:timeBudget.visit(p.id).minutes});
}
function scheduleMarkup(p,d){
  const result=scheduleFor(p,d),e=result.evidence;
  return (e?'<small>'+html(e.text)+' · <a href="'+html(e.url)+'" target="_blank" rel="noopener noreferrer">Источник ('+html(e.checked)+')</a></small>':'')+
    (result.warnings.length?'<small class="trip-schedule-warning">'+html(result.warnings.join(' · '))+'</small>':'');
}
function daySummary(d){
  const issues=[d.unknown?'Не задано время посещения: '+d.unknown:null,d.road===null?'Не задано время дороги':null,d.invalidWindow?'Конец дня должен быть позже начала':null,d.over?'Учтённое время превышает доступное на '+formatMinutes(d.known-d.window):null].filter(Boolean);
  const remainder=d.complete&&d.window!==null&&!d.invalidWindow&&!d.over?' · свободно '+formatMinutes(d.window-d.known):'';
  return {budget:(d.complete?'Ориентировочно ':'Учтено ')+formatMinutes(d.known)+remainder,warning:issues.join(' · ')};
}
function updateDaySummaries(days=currentDays()){
  for(const d of days){
    const card=$('trip-days-list').querySelector('[data-day-card="'+CSS.escape(d.id)+'"]');
    if(!card)continue;
    const summary=daySummary(d);
    card.querySelector('.trip-day-budget').textContent=summary.budget;
    for(const p of d.stops){const field=card.querySelector('[data-schedule-for="'+CSS.escape(p.id)+'"]');if(field)field.innerHTML=scheduleMarkup(p,d);}
    const warning=card.querySelector('p.trip-day-warning');
    warning.textContent=summary.warning;warning.hidden=!summary.warning;
  }
  const total=days.reduce((sum,d)=>sum+d.known,0);
  $('trip-days-total').textContent='Дней: '+days.length+' · '+(days.every(d=>d.complete)?'Ориентировочно ':'Учтено ')+formatMinutes(total)+(days.some(d=>!d.complete)?' · итог неполный':'');
}
function renderDays(){
  if(!daysDialog.open)return;
  const days=currentDays();
  const field=(d,key,label,type,value,extra='')=>'<label for="day-'+key+'-'+html(d.id)+'">'+label+'</label><input id="day-'+key+'-'+html(d.id)+'" type="'+type+'" data-day-id="'+html(d.id)+'" data-day-field="'+key+'" value="'+html(String(value??''))+'" '+extra+'>';
  $('trip-days-list').innerHTML=days.map((d,i)=>
    '<section class="trip-day-card" data-day-card="'+html(d.id)+'"><h3>День '+(i+1)+'</h3><ol>'+d.stops.map((p,j)=>{
      const v=timeBudget.visit(p.id);
      return '<li><strong>'+html(p.name)+'</strong><small>'+html(v.minutes===null?'Время неизвестно':formatMinutes(v.minutes)+(v.kind==='recommended'?' · рекомендация':' · ваше время'))+'</small>'+
      '<label class="trip-arrival-label">Прибытие (необязательно)<input type="time" data-day-arrival="'+html(p.id)+'" data-day-id="'+html(d.id)+'" aria-label="'+html('Время прибытия: '+p.name)+'" value="'+html(d.arrivals[p.id]||'')+'"></label><div data-schedule-for="'+html(p.id)+'"></div>'+((i===0&&j===0)?'':'<label class="trip-round-label"><input type="checkbox" data-day-split="'+html(p.id)+'"'+(j===0?' checked':'')+'> Начать новый день с этой остановки</label>')+'</li>';
    }).join('')+'</ol><div class="trip-day-fields">'+field(d,'date','Дата поездки','date',d.date)+field(d,'start','Начало дня','time',d.start)+field(d,'end','Конец дня','time',d.end)+field(d,'road','Время дороги (мин)','number',d.road,'min="0" max="10080" step="1" placeholder="Не определено"')+field(d,'breaks','Отдых и резерв (мин)','number',d.breaks,'min="0" max="10080" step="1"')+'</div>'+
    (d.previous?'<p class="trip-note">Включите переезд от предыдущего дня.</p>':'')+(d.returns?'<p class="trip-note">Включите возвращение к первой остановке маршрута.</p>':'')+
    '<p class="trip-day-budget"></p><p class="trip-day-warning" hidden></p></section>'
  ).join('');
  updateDaySummaries(days);
}
function openDays(){if(!trip.places().length)return;if(!daysDialog.open)daysDialog.showModal();renderDays();}
$('trip-days-open').addEventListener('click',openDays);
$('map-trip-days-open').addEventListener('click',openDays);
$('trip-days-close').addEventListener('click',()=>daysDialog.close());
$('trip-days-edit-time').addEventListener('click',openTimeBudget);
$('trip-days-list').addEventListener('change',event=>{
  const field=event.target;
  const split=field.dataset.daySplit;
  if(split){dayPlan.split(split,field.checked);eventPlanner.refresh();renderDays();$('trip-days-list').querySelector('[data-day-split="'+CSS.escape(split)+'"]')?.focus({preventScroll:true});return;}
  const id=field.dataset.dayId,key=field.dataset.dayField;
  if(field.dataset.dayArrival){if(dayPlan.setArrival(id,field.dataset.dayArrival,field.value)){updateDaySummaries();eventPlanner.refresh();renderPrintPlan();}return;}
  if(!id||!key)return;
  const d=currentDays().find(day=>day.id===id);if(!d)return;
  const v=['start','end','date'].includes(key)?field.value:parseMinutes(field.value);
  const valid=!field.validity.badInput&&(key==='road'&&field.value===''||v!==null);
  if(!valid||!dayPlan.set(id,key,v,d.signature)){field.value=d[key]??'';return;}
  updateDaySummaries();eventPlanner.refresh();renderPrintPlan();
});
// Visit-time changes already refresh the day plan synchronously. Do not rebuild its inputs on the asynchronous dialog close event.
// Create a local, readable print preview from the same route and time model.
const printDialog=$('trip-print-dialog');
function renderPrintPlan(){
  if(!printDialog.open)return;
  const detailed=$('trip-print-detail').checked;
  const cost=expenses.summary(trip.places());
  const scheduleDays=new Map(currentDays().flatMap(d=>d.stops.map(p=>[p.id,d])));
  const costById=new Map(cost.rows.map(row=>[row.id,row]));
  const plan=buildPrintPlan({places:trip.places(),visit:id=>timeBudget.visit(id),budget:currentTimeBudget(),days:$('trip-print-days').checked?currentDays():null,round:trip.isRoundTrip(),mode:$('trip-mode').value,origin:location.origin});
  const link=(href,label)=>href?'<a href="'+html(href)+'" target="_blank" rel="noopener noreferrer">'+html(label)+'</a>':'';
  const para=(label,value)=>value?'<p><strong>'+html(label)+':</strong> '+html(value)+'</p>':'';
  $('trip-print-content').innerHTML='<header class="trip-print-heading"><p>Прихопёрье · персональный путеводитель</p><h1>Моё путешествие</h1><p>'+html(plan.mode)+' · '+plan.count+' остановок · '+(plan.round?'круговой маршрут':'линейный маршрут')+'</p><p><strong>'+(plan.complete?'Ориентировочная продолжительность: ':'Учтено (итог неполный): ')+html(plan.known)+'</strong></p><p>План составлен посетителем. Уточните режим работы, доступ, запись и стоимость перед выездом.</p></header>'+
    plan.groups.map(g=>'<section class="trip-print-group"><h2>'+html(g.title)+'</h2>'+
      ((g.start||g.end)?para('Дневное окно',(g.start||'не задано')+' — '+(g.end||'не задано')):'')+
      '<p>Дорога: '+html(g.road)+' · отдых и резерв: '+html(g.breaks)+' · '+(g.complete?'ориентировочно ':'учтено ')+html(g.known)+'</p>'+
      (g.warnings.length?'<p class="trip-print-warning">'+html(g.warnings.join(' · '))+'</p>':'')+
      g.stops.map(p=>'<section class="trip-print-stop" data-print-stop="'+html(p.id)+'"><h3>'+p.number+'. '+html(p.name)+'</h3>'+
        para('Адрес / ориентир',p.address||'Не указан')+para('Посещение',p.minutes+(p.timeKind==='Не определено'?'':' · '+p.timeKind))+para('Доступ',p.access)+(()=>{const d=scheduleDays.get(p.id),place=placeById.get(p.id),result=scheduleFor(place,d);return para('Дата',d?.date)+para('Прибытие',d?.arrivals?.[p.id])+ (result.evidence?para('Опубликованный режим',result.evidence.text)+ '<p>'+link(result.evidence.url,'Источник ('+result.evidence.checked+')')+'</p>':'')+(result.warnings.length?para('Проверить',result.warnings.join(' · ')):'');})()+(costById.has(p.id)?para('Учтённые расходы',expenseLabel(costById.get(p.id))):'')+
        para('Навигация',p.navigation)+(p.coordinates?para('Координаты',p.coordinates):'')+
        (detailed?para('О месте',p.description)+para('Что посмотреть',p.see):'')+para('Перед поездкой',p.visit)+
        '<p class="trip-print-links">'+link(p.card,p.card)+(p.official?' · '+link(p.official,p.official):'')+'</p></section>').join('')+'</section>').join('')+
    eventPlanner.printHtml()+(plan.returnTo?para('Возвращение к старту',plan.returnTo):'')+(cost.count?'<section class="trip-print-group"><h2>Учтённые расходы</h2>'+cost.additional.map(row=>para(row.name,formatExpense(row.amount))).join('')+para('Итого по указанным суммам',formatExpense(cost.total))+'<p>Неуказанные суммы и топливо не включены.</p></section>':'')+'<footer class="trip-print-footer">Путеводитель «Прихопёрье» · '+link(plan.origin,plan.origin)+'<p>Время приблизительное. Расписание посещения, проживание и стоимость не подтверждаются этим планом.</p></footer>';
  $('trip-print-now').disabled=!plan.count;
}
function openPrintPlan(){
  if(!trip.places().length)return;
  $('trip-print-days').checked=currentDays().length>1;
  if(!printDialog.open)printDialog.showModal();
  renderPrintPlan();
}
$('trip-print-open').addEventListener('click',openPrintPlan);
$('map-trip-print-open').addEventListener('click',openPrintPlan);
$('trip-print-close').addEventListener('click',()=>printDialog.close());
$('trip-print-days').addEventListener('change',renderPrintPlan);
$('trip-print-detail').addEventListener('change',renderPrintPlan);
$('trip-print-now').addEventListener('click',()=>{
  if(!trip.places().length)return;
  renderPrintPlan();
  document.body.classList.add('trip-print-active');
  try{window.print();}finally{document.body.classList.remove('trip-print-active');}
});
window.addEventListener('beforeprint',()=>{if(printDialog.open){renderPrintPlan();document.body.classList.add('trip-print-active');}});
window.addEventListener('afterprint',()=>document.body.classList.remove('trip-print-active'));
printDialog.addEventListener('close',()=>document.body.classList.remove('trip-print-active'));
const libraryDialog=$('trip-library-dialog');
const libraryMessages={name:'Введите название путешествия.',full:'Достигнут лимит сохранённых копий. Удалите ненужную копию; черновик не изменён.',missing:'Копия не найдена. Обновите список.',storage:'Не удалось записать данные в браузере. Проверьте доступность хранилища и свободное место.'};
function renderTripLibrary(){
  const result=tripLibrary.list();
  $('trip-library-count').textContent=result.ok?'('+result.trips.length+')':'';
  if(!libraryDialog.open)return;
  $('trip-library-list').innerHTML=result.trips.map(t=>'<li><div><strong>'+html(t.name)+'</strong><small>Остановок: '+t.count+' · событий: '+t.events+' · '+(t.mode==='pd'?'пешком':'на машине')+(t.round?' · круговой':'')+'</small></div><div class="trip-library-actions"><button class="button outline" type="button" data-library-action="open" data-library-id="'+html(t.id)+'">Открыть копию</button><button class="button outline" type="button" data-library-action="rename" data-library-id="'+html(t.id)+'">Переименовать</button><button class="button outline" type="button" data-library-action="remove" data-library-id="'+html(t.id)+'">Удалить</button></div></li>').join('');
  if(!result.ok)$('trip-library-status').textContent=libraryMessages.storage;
  else if(!result.trips.length)$('trip-library-list').innerHTML='<li>Пока нет сохранённых путешествий.</li>';
}
function openTripLibrary(){
  if(!libraryDialog.open)libraryDialog.showModal();
  $('trip-library-status').textContent='';
  renderTripLibrary();
}
$('trip-library-open').addEventListener('click',openTripLibrary);
$('trip-save-open').addEventListener('click',()=>{
  openTripLibrary();
  $('trip-library-name').focus();
});
$('map-trip-library-open').addEventListener('click',openTripLibrary);
$('trip-library-close').addEventListener('click',()=>libraryDialog.close());
function libraryFeedback(result,success){
  $('trip-library-status').textContent=result.ok?success:libraryMessages[result.issue]||'Не удалось выполнить действие.';
  renderTripLibrary();
}
function loadLibraryDraft(id){
  if(!persistTripMode()){libraryFeedback({ok:false,issue:'storage'},'');return;}
  const result=tripLibrary.open(id);
  if(!result.ok){libraryFeedback(result,'');return;}
  // Reload all independent plan stores together; never combine two trips.
  restoreTripMode();trip.reload();timeBudget.reload();dayPlan.reload();expenses.reload();eventPlanner.refresh();
  $('trip-storage-warning').hidden = true;
  resetRoad();renderEndpointControls();tripView.render();updateIdeaButton();
  if(state.tripOnly&&!trip.places().length)clearFilters();
  render();
  if(timeDialog.open)renderTimeStops();
  libraryFeedback(result,(id===null?'Новый черновик готов.':'Копия открыта для редактирования.')+(result.backup?' Предыдущий черновик сохранён автоматически.':''));
}
$('trip-library-form').addEventListener('submit',event=>{
  event.preventDefault();
  if(!persistTripMode()){libraryFeedback({ok:false,issue:'storage'},'');return;}
  const result=tripLibrary.save($('trip-library-name').value);
  if(result.ok)$('trip-library-name').value='';
  libraryFeedback(result,'Копия сохранена в этом браузере.');
});
$('trip-library-new').addEventListener('click',()=>loadLibraryDraft(null));
$('trip-library-list').addEventListener('click',event=>{
  const button=event.target.closest('[data-library-action]');if(!button)return;
  const id=button.dataset.libraryId,action=button.dataset.libraryAction;
  if(action==='open'){loadLibraryDraft(id);return;}
  const entry=tripLibrary.list().trips.find(t=>t.id===id);
  if(!entry){libraryFeedback({ok:false,issue:'missing'},'');return;}
  if(action==='rename'){
    const name=window.prompt('Название путешествия',entry.name);
    if(name!==null)libraryFeedback(tripLibrary.rename(id,name),'Название обновлено.');
  }else if(action==='remove'&&window.confirm('Удалить сохранённую копию «'+entry.name+'»? Текущий черновик не изменится.')){
    libraryFeedback(tripLibrary.remove(id),'Копия удалена.');
  }
});
// Load a compact evidence index only when the visitor opens the pre-trip checklist.
const readinessDialog=$('trip-readiness-dialog');
let readinessData=null,readinessRequest=null,readinessFailed=false;
function renderReadiness(){
  if(!readinessDialog.open)return;
  if(!readinessData){
    $('trip-readiness-status').textContent=readinessFailed?'Не удалось загрузить сведения. Откройте карточки мест или попробуйте ещё раз.':'Загружаем условия посещения…';
    $('trip-readiness-list').innerHTML=trip.places().map(p=>'<p>'+linkPlace(p,html(p.name))+'</p>').join('');
    return;
  }
  const attentionOnly=$('trip-readiness-attention').checked;
  const days=currentDays();
  const grouped=days.map(d=>d.stops.map(p=>({p,info:visitReadiness(p,readinessData),schedule:scheduleFor(p,d),day:d})));
  const all=grouped.flat(),attention=all.filter(row=>(row.info.attention||row.schedule.warnings.length)).length;
  $('trip-readiness-status').textContent='Остановок: '+all.length+' · с предупреждениями: '+attention+' · с редакционными сведениями: '+all.filter(row=>row.info.hasEvidence).length+'. Отсутствие предупреждений не подтверждает доступность.';
  const sourceLink=f=>{
    let href='';try{const u=new URL(f.url);if(['https:','http:'].includes(u.protocol))href=u.href;}catch{}
    const date=/^\d{4}-\d{2}-\d{2}$/.test(f.checked||'')?f.checked.split('-').reverse().join('.'):'дата не указана';
    return '<small>Сверено: '+html(date)+(f.age==='recorded'?'':' · повторно уточнить')+(href?' · <a href="'+html(href)+'" target="_blank" rel="noopener noreferrer">'+html(f.label||'Источник')+'</a>':'')+'</small>';
  };
  $('trip-readiness-list').innerHTML=grouped.map((rows,i)=>{
    const shown=rows.filter(row=>!attentionOnly||row.info.attention||row.schedule.warnings.length);
    if(!shown.length)return '';
    return '<section class="trip-readiness-group">'+(days.length>1?'<h3>День '+(i+1)+'</h3>':'')+shown.map(({p,info,schedule,day})=>
      '<article class="trip-readiness-stop" data-readiness-stop="'+html(p.id)+'"><h4>'+linkPlace(p,html(p.name))+'</h4><p class="trip-note">'+html(p.locality)+' · '+html(accessLabels[p.access]||'Доступ уточнить')+'</p>'+
      ((day.date||day.arrivals?.[p.id])?'<p class="trip-note">План: '+html(day.date||'дата не задана')+(day.arrivals?.[p.id]?' · прибытие '+html(day.arrivals[p.id]):'')+'</p>':'')+
      (schedule.warnings.length?'<p class="trip-schedule-warning">'+html(schedule.warnings.join(' · '))+'</p>':'')+
      (info.reasons.length?'<ul class="trip-readiness-warnings">'+info.reasons.map(reason=>'<li>'+html(reason)+'</li>').join('')+'</ul>':'<p class="trip-note">Специальные предупреждения в базе не указаны. Уточните условия при необходимости.</p>')+
      (info.facts.length?'<dl>'+info.facts.map(f=>'<div><dt>'+html(f.title)+'</dt><dd>'+html(f.text)+(f.phone&&/^\+\d{10,15}$/.test(f.phone.number||'')?' <a href="tel:'+html(f.phone.number)+'">'+html(f.phone.label||f.phone.number)+'</a>':'')+sourceLink(f)+'</dd></div>').join('')+'</dl>':'<p class="trip-note">Дополнительных сведений пока нет.</p>')+
      (p.visit?'<p><strong>Перед поездкой:</strong> '+html(p.visit)+'</p>':'')+'</article>').join('')+'</section>';
  }).join('')||'<p>Нет остановок по выбранному фильтру.</p>';
}
async function openReadiness(){
  if(!trip.places().length)return;
  if(!readinessDialog.open)readinessDialog.showModal();
  readinessFailed=false;renderReadiness();
  if(readinessData)return;
  if(!readinessRequest)readinessRequest=import('./data/visit-readiness.js?v=4').then(module=>{readinessData=module.default;}).catch(()=>{readinessFailed=true;}).finally(()=>{readinessRequest=null;});
  await readinessRequest;renderReadiness();
}
$('trip-readiness-open').addEventListener('click',openReadiness);
$('map-trip-readiness-open').addEventListener('click',openReadiness);
$('trip-readiness-close').addEventListener('click',()=>readinessDialog.close());
$('trip-readiness-attention').addEventListener('change',renderReadiness);
function timeSignature(){
  return JSON.stringify([trip.places().map(p=>p.id),$('trip-mode').value,trip.isRoundTrip()]);
}
function currentTimeBudget(){
  return timeBudget.summary(trip.places(),{roadMinutes:road?.points?road.minutes:null,round:trip.isRoundTrip(),signature:timeSignature()});
}
function renderTimeSummary(){
  eventPlanner.refresh();
  renderDays();
  renderReadiness();
  renderExpenseSummary();
  renderPrintPlan();
  const t=currentTimeBudget();
  const status=t.complete?'Ориентировочно '+formatMinutes(t.knownMinutes):'Учтено '+formatMinutes(t.knownMinutes)+' · итог неполный';
  const details=[t.unknown?'Не задано время: '+t.unknown:null,t.road===null?'Время дороги неизвестно':null].filter(Boolean).join(' · ');
  const caption=status+(details?' · '+details:'');
  $('trip-time-summary').textContent=caption;
  $('map-trip-time-summary').textContent=caption;
  if(!timeDialog.open) return;
  $('trip-time-total').textContent='Посещение: '+formatMinutes(t.visitMinutes)+' · отдых и резерв: '+formatMinutes(t.breaks)+' · дорога: '+(t.road===null?'не определена':formatMinutes(t.road))+' · '+caption;
  $('trip-time-road-note').textContent=t.roadKind==='custom'?'Используется ваша оценка всей дороги.':t.roadKind==='calculated'?'Используется расчёт дорожного сервиса.':t.roadKind==='none'?'В маршруте одна остановка; переезд между остановками не требуется.':'Полное время дороги не рассчитано. Можно указать свою оценку.';
}
function renderTimeStops(){
  const ordered=trip.places();
  $('trip-time-stops').innerHTML=ordered.map(p=>{
    const v=timeBudget.visit(p.id),r=recommendations[p.id];
    const hint=r?'Рекомендация: '+formatMinutes(r.min)+(r.max!==r.min?' – '+formatMinutes(r.max):'')+' (план: '+formatMinutes(r.max)+').':'Рекомендации пока нет.';
    return '<li><label for="visit-time-'+html(p.id)+'">'+html(p.name)+'</label><small>'+html(hint)+(r?' <a href="'+html(durationSource)+'" target="_blank" rel="noopener noreferrer">Источник</a>':'')+'</small><div class="trip-time-input-row"><input id="visit-time-'+html(p.id)+'" type="number" min="0" max="10080" step="1" placeholder="Не определено" data-visit-time="'+html(p.id)+'" value="'+(v.minutes??'')+'"><span data-time-kind="'+html(p.id)+'">'+(v.kind==='recommended'?'Рекомендованное':v.kind==='custom'?'Ваше время':'Не определено')+'</span><button type="button" class="button outline" data-time-reset="'+html(p.id)+'">'+(r?'Сбросить к рекомендации':'Сбросить')+'</button></div></li>';
  }).join('');
  $('trip-time-breaks').value=timeBudget.getBreaks();
  $('trip-time-road').value=timeBudget.getRoad(timeSignature())??'';
  $('trip-time-road').disabled=ordered.length<2;
  renderTimeSummary();
}
function openTimeBudget(){
  if(!trip.places().length)return;
  if(!timeDialog.open)timeDialog.showModal();
  renderTimeStops();
}
$('trip-time-open').addEventListener('click',openTimeBudget);
$('map-trip-time-open').addEventListener('click',openTimeBudget);
$('trip-time-close').addEventListener('click',()=>timeDialog.close());
$('trip-time-stops').addEventListener('change',event=>{
  const field=event.target.closest('[data-visit-time]');if(!field)return;
  const id=field.dataset.visitTime;
  const value=parseMinutes(field.value);
  if(field.validity.badInput||(field.value!==''&&value===null)){field.value=timeBudget.visit(id).minutes??'';notify('Укажите целое число минут от 0 до 10080.');return;}
  timeBudget.setVisit(id,value);
  $('trip-time-stops').querySelector('[data-time-kind="'+CSS.escape(id)+'"]').textContent=value===null?'Не определено':'Ваше время';
  renderTimeSummary();
});
$('trip-time-stops').addEventListener('click',event=>{
  const button=event.target.closest('[data-time-reset]');if(!button)return;
  const id=button.dataset.timeReset;timeBudget.resetVisit(id);renderTimeStops();
  $('trip-time-stops').querySelector('[data-time-reset="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
});
$('trip-time-breaks').addEventListener('change',event=>{
  const v=parseMinutes(event.target.value);
  if(v===null){event.target.value=timeBudget.getBreaks();return;}
  timeBudget.setBreaks(v);renderTimeSummary();
});
$('trip-time-road').addEventListener('change',event=>{
  const v=parseMinutes(event.target.value);
  if(event.target.validity.badInput||(event.target.value!==''&&v===null)){event.target.value=timeBudget.getRoad(timeSignature())??'';return;}
  timeBudget.setRoad(v,timeSignature());renderTimeSummary();
});
function renderEndpointControls(){
  const ordered=trip.places(), round=trip.isRoundTrip();
  for(const prefix of ['trip-endpoint','map-endpoint']){
    const start=$(prefix+'-start'),end=$(prefix+'-end'),check=$(prefix+'-round');
    const options=ordered.map(p=>'<option value="'+html(p.id)+'">'+html(p.name)+'</option>').join('');
    for(const field of [start,end]) if(field.dataset.options!==options){field.innerHTML=options;field.dataset.options=options;}
    start.value=ordered[0]?.id||'';
    end.value=(round?ordered[0]:ordered.at(-1))?.id||'';
    start.disabled=ordered.length<2;end.disabled=round||ordered.length<2;
    check.checked=round;check.disabled=ordered.length<2;
  }
}
for(const prefix of ['trip-endpoint','map-endpoint']){
  for(const endpoint of ['start','end']) $(prefix+'-'+endpoint).addEventListener('change',event=>{
    if(trip.setEndpoint(event.target.value,endpoint==='end')) updateTrip();
  });
  $(prefix+'-round').addEventListener('change',event=>{trip.setRoundTrip(event.target.checked);updateTrip();});
}
function openOptimization(){
  const ordered=trip.places();
  const round=trip.isRoundTrip();
  const result=proposeTripOrder(ordered,round);
  $('trip-optimize-constraint').textContent=round?'Начальная остановка сохраняется, возвращение включено в расчёт.':'Первая и последняя остановки сохраняются.';
  pendingOptimization=null;
  $('trip-optimize-order').replaceChildren();
  $('trip-optimize-apply').hidden=true;
  $('trip-optimize-comparison').hidden=Boolean(result.issue);
  const messages={few:round?'Для кругового маршрута нужны не менее трёх остановок.':'Нужно не менее четырёх остановок: первая и последняя фиксированы.',many:'Для этой версии оптимизации выберите до 40 остановок.',uncertain:'Для сравнения нужны подтверждённые точки для навигации у всех остановок. Уточните координаты или измените состав маршрута.',duplicate:'В маршруте обнаружены повторяющиеся остановки.'};
  if(result.issue) $('trip-optimize-status').textContent=messages[result.issue];
  else {
    $('trip-optimize-before').textContent=kmFormat.format(result.before)+' км';
    $('trip-optimize-after').textContent=kmFormat.format(result.after)+' км';
    $('trip-optimize-status').textContent=result.changed?'Предлагаем сократить расстояние между остановками по прямой на '+kmFormat.format(result.before-result.after)+' км.':'Более короткий порядок этим методом не найден.';
    $('trip-optimize-order').innerHTML=result.ids.map(id=>'<li>'+html(placeById.get(id).name)+'</li>').join('');
    if(result.changed){
      pendingOptimization={expected:ordered.map(p=>p.id),next:result.ids,round};
      $('trip-optimize-apply').hidden=false;
    }
  }
  if(!optimizeDialog.open) optimizeDialog.showModal();
}
$('trip-optimize').addEventListener('click',openOptimization);
$('map-trip-optimize').addEventListener('click',openOptimization);
$('trip-optimize-close').addEventListener('click',()=>optimizeDialog.close());
optimizeDialog.addEventListener('close',()=>{pendingOptimization=null;});
$('trip-optimize-apply').addEventListener('click',()=>{
  const proposal=pendingOptimization;
  if(!proposal) return;
  if(proposal.round!==trip.isRoundTrip()||!trip.reorder(proposal.next,proposal.expected)){
    openOptimization();
    $('trip-optimize-status').textContent='Маршрут изменился. Проверьте обновлённое предложение.';
    return;
  }
  optimizeDialog.close();
  updateTrip();
  notify('Порядок остановок обновлён. При необходимости пересчитайте дорогу.');
});

function closeMapTripEditor(restoreFocus=false){
  $('map-trip-editor').hidden=true;
  $('map-trip-edit').setAttribute('aria-expanded','false');
  if(restoreFocus&&!$('road-result').hidden) $('map-trip-edit').focus({preventScroll:true});
}
function renderMapTripEditor(){
  const ordered=trip.places();
  $('map-trip-edit').querySelector('span').textContent='Остановки · '+ordered.length;
  if($('map-trip-editor').hidden) return;
  const stops=$('map-trip-editor-stops');
  const previous=stops.scrollTop;
  const key=ordered.map(p=>p.id).join('|');
  if(stops.dataset.order===key) return;
  stops.dataset.order=key;
  const navigable=ordered.filter(canNavigate).length;
  $('map-trip-editor-status').textContent='Остановок: '+ordered.length+' · доступно для навигации: '+navigable+'. Изменение порядка отменяет прежний расчёт дороги.';
  stops.innerHTML=ordered.map((p,i)=>{
    const controls=[['up','Выше',i===0],['down','Ниже',i===ordered.length-1],['close','Удалить',false]].map(([action,label,disabled])=>
      '<button class="trip-step-button" type="button" data-map-trip-action="'+action+'" data-map-stop="'+html(p.id)+'" aria-label="'+html(label+' — '+p.name)+'" title="'+label+'"'+(disabled?' disabled':'')+'>'+icon(action)+'</button>').join('');
    return '<li><span class="stop-number">'+(i+1)+'</span><div class="map-trip-stop-name">'+linkPlace(p,html(p.name))+
      '<small>'+html(navigationLabel(p))+'</small></div><div class="map-trip-stop-controls">'+
      (hasMapPoint(p)?'<button class="trip-step-button" type="button" data-map-trip-action="focus" data-map-stop="'+html(p.id)+'" aria-label="'+html('Показать на карте — '+p.name)+'" title="Показать на карте">'+icon('pin')+'</button>':'')+controls+'</div></li>';
  }).join('');
  stops.scrollTop=previous;
}
$('map-trip-edit').addEventListener('click',()=>{
  if(!$('map-trip-editor').hidden){closeMapTripEditor(true);return;}
  if(!state.tripOnly||!trip.places().length) return;
  map.closePanels();
  $('map-trip-editor').hidden=false;
  $('map-trip-edit').setAttribute('aria-expanded','true');
  renderMapTripEditor();
  $('map-trip-editor-title').focus({preventScroll:true});
});
$('map-trip-editor-close').addEventListener('click',()=>closeMapTripEditor(true));
$('map-trip-editor-stops').addEventListener('click',event=>{
  const button=event.target.closest('[data-map-trip-action]');
  if(!button||button.disabled||!state.tripOnly) return;
  const {mapTripAction:action,mapStop:id}=button.dataset;
  const index=trip.places().findIndex(p=>p.id===id);
  if(index<0) return;
  if(action==='focus'){
    closeMapTripEditor();
    map.focusPlace(id);
    $('map-preview').querySelector('h3 a')?.focus({preventScroll:true});
    return;
  }
  if(action==='close') trip.remove(id);
  else if(action==='up'||action==='down') trip.move(id,action==='up'?-1:1);
  else return;
  updateTrip();
  if(!trip.places().length){
    $('catalog-title').focus({preventScroll:true});
    return;
  }
  const stops=$('map-trip-editor-stops');
  const same=stops.querySelector('[data-map-stop="'+CSS.escape(id)+'"][data-map-trip-action="'+action+'"]:not(:disabled)');
  const next=stops.children[Math.min(index,stops.children.length-1)]?.querySelector('a');
  (same||next||$('map-trip-editor-close')).focus({preventScroll:true});
});
$('map-area-toggle').addEventListener('click',()=>closeMapTripEditor());
$('map-pins').addEventListener('click',event=>{if(event.target.closest('[data-pin]')) closeMapTripEditor();});
$('map-trip-editor').addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeMapTripEditor(true);}
});

function renderRoadStatus() {
  renderTimeSummary();
  const onMap = state.tripOnly && state.view === 'map' && trip.places().length > 0;
  $('road-result').hidden = !onMap;
  if (!onMap) {closeMapTripEditor();return;}
  renderMapTripEditor();
  const status = roadCaption();
  if ($('road-status').textContent !== status) $('road-status').textContent = status;
  const result = routeInYandex(trip.places(), $('trip-mode').value,trip.isRoundTrip());
  const external = $('road-yandex');
  external.hidden = !result.url;
  if (result.url) external.href = result.url;
  else external.removeAttribute('href');
  const build = $('map-trip-build');
  build.hidden = !!road?.points || !(result.url || result.tooLong);
  build.disabled = road?.issue === 'loading';
  $('road-fix').hidden = !road?.points;
  $('map-canvas').setAttribute('aria-label', road?.points ? 'Маршрут по дорожной сети' : 'Расстояния по прямой от Борисоглебска');
}

async function buildRoad(mode) {
  const request = routeRequest(trip.places(), mode,trip.isRoundTrip());
  openItinerary();
  const run = ++roadRun;
  road = request.issue ? request : {issue: 'loading'};
  renderRoadStatus();
  if (request.issue) return;
  const result = await requestRoadPath(request);
  if (run !== roadRun) return;
  road = {...result, mode};
  render();
}

function updateTrip() {
  tripView.render();
  updateIdeaButton();
  refreshItinerary();
}

function jumpToPlanner() {
  setMapFullscreen(false,false);
  const url = new URL(location.href);
  url.searchParams.delete('place');
  url.searchParams.delete('route');
  url.hash = 'planner';
  const pageState = {...history.state};
  delete pageState.portalDetail;
  history.replaceState(pageState, '', url);
  renderDetailFromUrl();
  $('planner-disclosure').open = true;
  $('planner').scrollIntoView({ block: 'start' });
  $('planner-title').focus({ preventScroll: true });
}

function flagFavorite(id) {
  if (!placeById.has(id)) return;
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  try {
    localStorage.setItem(bookmarkKey, JSON.stringify([...saved]));
  } catch {
    notify('Изменение избранного действует до обновления страницы. Браузер не записал данные.');
  }
  if (state.savedOnly) render();
  else updateSaved();
}

function moveToCatalog() {
  $('catalog').scrollIntoView({ block: 'start' });
  $('catalog-title').focus({ preventScroll: true });
}

// Move the existing map rather than creating a second map or duplicating controls.
const fullscreenMap = $('map-fullscreen');
const mapPanel = $('map-panel');
const mapHome = document.createComment('map-panel-home');
mapPanel.before(mapHome);
function setMapFullscreen(open, restoreFocus=true) {
  if (open && !fullscreenMap.open && !mapPanel.hidden) {
    fullscreenMap.append(mapPanel);
    $('map-fullscreen-toggle').setAttribute('aria-expanded','true');
    $('map-fullscreen-toggle').querySelector('span').textContent='Свернуть карту';
    $('map-back-list').hidden=false;
    $('map-gesture-hint').textContent='Перемещайте карту одним пальцем или мышью; масштаб — двумя пальцами, колёсиком или кнопками.';
    fullscreenMap.showModal();
    $('map-fullscreen-toggle').focus({preventScroll:true});
  } else if (!open && fullscreenMap.open) {
    fullscreenMap.close();
    mapHome.after(mapPanel);
    $('map-fullscreen-toggle').setAttribute('aria-expanded','false');
    $('map-fullscreen-toggle').querySelector('span').textContent='На весь экран';
    $('map-back-list').hidden=true;
    $('map-gesture-hint').textContent='Для свободного перемещения и масштабирования откройте карту на весь экран.';
    if(restoreFocus && !mapPanel.hidden) $('map-fullscreen-toggle').focus({preventScroll:true});
  }
}
$('map-fullscreen-toggle').addEventListener('click',()=>setMapFullscreen(!fullscreenMap.open));
fullscreenMap.addEventListener('cancel',event=>{event.preventDefault();setMapFullscreen(false);});
$('map-back-list').addEventListener('click',()=>{
  const selected=map.snapshot().activePlace;
  setMapFullscreen(false,false);
  showView('list');
  if(selected){
    const index=filtered().results.findIndex(p=>p.id===selected);
    if(index>=0){
      state.limit=Math.max(pageSize,Math.ceil((index+1)/pageSize)*pageSize);
      render();
      const card=$('card-grid').querySelector('[data-focus-map="'+CSS.escape(selected)+'"]');
      if(card){card.closest('.place-card').scrollIntoView({block:'center'});card.focus({preventScroll:true});return;}
    }
  }
  moveToCatalog();
});

function showView(view, scroll = false) {
  if(view==='list') setMapFullscreen(false,false);
  state.view = view;
  state.limit = pageSize;
  render();
  if (scroll) moveToCatalog();
}

let toastTimer, activeToast;
function notify(message) {
  const toast = $(detail.open ? 'detail-toast' : fullscreenMap.open ? 'map-toast' : 'toast');
  if (activeToast && activeToast !== toast) activeToast.hidden = true;
  activeToast = toast;
  toast.hidden = false;
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
}

const detail = $('detail');
let placeSources;
function renderDetailFromUrl() {
  const active = new URL(location.href);
  const place = placeById.get(active.searchParams.get('place'));
  const route = routeById.get(active.searchParams.get('route'));
  if (!place && !route) {
    if (detail.open) detail.close();
    $('detail-content').replaceChildren();
    return;
  }
  $('detail-content').innerHTML = place ? placeDetail(place) : routeDetail(route);
  const videoSlot=$('detail-content').querySelector('[data-detail-videos]');
  if(videoSlot)Promise.all([loadVideoCatalog(),loadVideoRenderer()]).then(([data,renderer])=>{
    if(videoSlot.isConnected){
      renderer.installVkVideoPlayers(detail);
      videoSlot.innerHTML=renderer.renderVideoSection(place?'place':'route', (place??route).id, data);
    }
  }).catch(()=>{if(videoSlot.isConnected)videoSlot.innerHTML='<p><a href="'+html((place??route).path+'#videos-h')+'">Видео на странице путеводителя</a></p>';});
  if (place) {
    const container = $('legacy-place-sources');
    placeSources ||= import('./data/place-sources.js?v=mural-date-1').then(module => module.default);
    placeSources.then(sources => {
      if (container.isConnected && sources[place.id]?.length) container.innerHTML = sourcesList(sources[place.id]);
    }).catch(() => {});
  }
  updateIdeaButton();
  detail.setAttribute('aria-labelledby', 'detail-title');
  if (!detail.open) detail.showModal();
  detail.scrollTop = 0;
  $('detail-close').focus({ preventScroll: true });
}

function openDetail(kind, id) {
  history.pushState({ portalDetail: true }, '', detailUrl(kind, id) + location.hash);
  renderDetailFromUrl();
}

function closeDetail() {
  if (history.state?.portalDetail) {
    history.back();
    return;
  }
  const url = new URL(location.href);
  url.searchParams.delete('place');
  url.searchParams.delete('route');
  history.replaceState(null, '', url);
  renderDetailFromUrl();
}

async function share(button) {
  const current = new URL(location.href);
  const place = placeById.get(current.searchParams.get('place'));
  const route = routeById.get(current.searchParams.get('route'));
  const url = new URL(place?.path || route?.path || current, location.origin);
  url.hash = '';
  try {
    await navigator.clipboard.writeText(url.href);
  } catch {
    const field = document.createElement('textarea');
    field.value = url.href;
    field.setAttribute('aria-label', 'Ссылка на карточку');
    field.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01';
    detail.append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    if (!copied) window.prompt('Скопируйте ссылку на карточку', url.href);
    button.focus();
    if (!copied) return;
  }
  const caption = button.querySelector('span');
  caption.textContent = 'Скопировано';
  setTimeout(() => { caption.textContent = 'Ссылка'; }, 2000);
}

$('category-options').innerHTML = Object.entries(categories).map(([key, category]) =>
  '<button class="category" type="button" data-category="' + key + '" aria-pressed="false">' +
  icon(category.icon) + '<span>' + html(category.label) + '</span></button>').join('');
for (const region of regionOrder) if (catalog.places.some(place => place.region === region)) $('region').add(new Option(region, region));
for (const [type, label] of Object.entries(catalog.lodgingTypes)) {
  if (catalog.places.some(place => place.lodgingType === type)) $('lodging').add(new Option(label, type));
}
readFilterUrl();
const smartCollections = buildCollections(catalog.places);
$('smart-collections').hidden = !smartCollections.length;
$('smart-collection-links').innerHTML = smartCollections.map(item =>
  '<a class="trip-start" href="' + html(item.href) + '">' + icon(item.icon) +
  '<span><strong>' + html(item.title) + '</strong><small>' + item.count + ' ' +
  plural(item.count, ['место','места','мест']) + ' · ' + html(item.description) +
  '</small></span><svg class="icon start-arrow" aria-hidden="true"><use href="#i-arrow"/></svg></a>').join('');
$('about-count').textContent = catalog.places.length + ' ' + plural(catalog.places.length, ['место', 'места', 'мест']);
document.addEventListener('click', event => {
  const mapTarget=event.target.closest('[data-focus-map]');
  if(mapTarget){showView('map',true);map.focusPlace(mapTarget.dataset.focusMap);return;}
  if ((state.tripOnly || state.savedOnly) && event.target.closest('a[href="#catalog"]')) {
    clearFilters();
    refreshCatalog();
  }
  const tripToggle = event.target.closest('[data-plan-toggle]');
  if (tripToggle) {
    const id = tripToggle.dataset.planToggle;
    const selected = trip.has(id);
    if (selected) trip.remove(id);
    else trip.add([id]);
    updateTrip();
    if (!trip.draftIsStored()) notify('Изменение маршрута действует до обновления страницы. План можно скопировать.');
    else if (!detail.open) notify(selected ? 'Остановка убрана' : 'Остановка в вашем маршруте');
    return;
  }
  const importIdea = event.target.closest('[data-add-idea]');
  if (importIdea) {
    trip.add(routeById.get(importIdea.dataset.addIdea).stops);
    updateTrip();
    return;
  }
  if (event.target.closest('[data-open-planner]')) {
    jumpToPlanner();
    return;
  }
  const bookmarkButton = event.target.closest('[data-save]');
  if (bookmarkButton) { flagFavorite(bookmarkButton.dataset.save); return; }
  const categoryButton = event.target.closest('[data-category]');
  if (categoryButton) {
    state.category = categoryButton.dataset.category;
    if (state.category !== 'stay' && appliedFilters.lodging) appliedFilters = { ...appliedFilters, lodging: '' };
    const feature = featureKeys(appliedFilters.feature, state.category).join(',');
    if (feature !== appliedFilters.feature) appliedFilters = { ...appliedFilters, feature };
    refreshCatalog();
    return;
  }
  const shareButton = event.target.closest('[data-share]');
  if (shareButton) { void share(shareButton); return; }
  const detailLink = event.target.closest('[data-route]');
  if (!detailLink || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  openDetail('route', detailLink.dataset.route);
});

$('query').addEventListener('input', refreshCatalog);
$('clear-query').addEventListener('click', () => {
  $('query').value = '';
  refreshCatalog();
  $('query').focus();
});
$('sort').addEventListener('change', refreshCatalog);

$('open-filters').addEventListener('click', () => {
  writeFilterFields(appliedFilters);
  $('lodging-control').hidden = state.category !== 'stay';
  updateFilterPreview();
  filterDialog.showModal();
});
$('close-filters').addEventListener('click', () => filterDialog.close());
filterDialog.addEventListener('click', event => {
  if (event.target !== filterDialog) return;
  const { left, right, top, bottom } = filterDialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) filterDialog.close();
});
$('filter-form').addEventListener('change', event => {
  if (event.target.id === 'region') fillLocalities();
  updateFilterPreview();
});
$('reset-filter-draft').addEventListener('click', () => {
  writeFilterFields(filterDefaults);
  updateFilterPreview();
  const apply = $('apply-filters');
  (apply.disabled ? $('region') : apply).focus();
});
$('filter-form').addEventListener('submit', event => {
  event.preventDefault();
  if ($('apply-filters').disabled) return;
  appliedFilters = readFilterFields();
  filterDialog.close();
  refreshCatalog();
});
$('applied-filters').addEventListener('click', event => {
  const chip = event.target.closest('[data-remove-filter]');
  if (!chip) return;
  const index = [...$('applied-filters').children].indexOf(chip);
  const id = chip.dataset.removeFilter;
  if (id.startsWith('feature:')) {
    appliedFilters = { ...appliedFilters, feature: featureKeys(appliedFilters.feature, state.category).filter(key => key !== id.slice(8)).join(',') };
  } else if (Object.hasOwn(filterDefaults, id)) appliedFilters = { ...appliedFilters, [id]: filterDefaults[id] };
  if (id === 'region') appliedFilters.locality = '';
  refreshCatalog();
  const chips = $('applied-filters').children;
  (chips[Math.min(index, chips.length - 1)] ?? $('open-filters')).focus({ preventScroll: true });
});

$('catalog-share').addEventListener('click', async () => {
  const url = filterUrl();
  for (const name of ['place', 'route', 'trip', 'move', 'round']) url.searchParams.delete(name);
  url.hash = 'catalog';
  try {
    await navigator.clipboard.writeText(url.href);
    notify('Ссылка на подборку скопирована');
  } catch {
    const field = $('catalog-share-url');
    field.value = url.href;
    $('catalog-share-fallback').hidden = false;
    field.focus();
    field.select();
  }
});

// Generate links only when requested. A new search never inherits a stale shared viewport.
// Request a single location only after a click. Keep it in memory, never
// in the URL, history snapshot or localStorage. Restore the earlier view on hide.
function clearVisitorLocation(restoreFocus=false) {
  locationRequest++;
  if(locationSession){map.clearLocation();locationSession=false;syncMapLayerButtons(map.snapshot());}
  $('map-location-box').hidden=true;
  $('map-nearby-toggle').hidden=true;
  $('map-locate').disabled=false;
  $('map-locate').querySelector('span').textContent='Где я';
  $('map-share-view').disabled=false;
  if(restoreFocus) $('map-locate').focus({preventScroll:true});
}
$('map-location-hide').addEventListener('click',()=>clearVisitorLocation(true));
$('map-locate').addEventListener('click',()=>{
  clearVisitorLocation();
  const request=++locationRequest;
  const message=$('map-location-status');
  $('map-location-box').hidden=false;
  if(!navigator.geolocation){message.textContent='Геолокация недоступна в этом браузере.';return;}
  $('map-locate').disabled=true;
  message.textContent='Определяем ваше положение…';
  const finish=text=>{if(request!==locationRequest)return;message.textContent=text;$('map-locate').disabled=false;};
  navigator.geolocation.getCurrentPosition(position=>{
    if(request!==locationRequest)return;
    const point={lat:position.coords.latitude,lon:position.coords.longitude,accuracy:position.coords.accuracy};
    if(!validLocation(point)||point.accuracy>10000){finish('Не удалось получить достаточно точное положение. Попробуйте ещё раз.');return;}
    if(distanceBetween(catalog.center,point)>100){finish('Вы за пределами зоны путеводителя — 100 км от Борисоглебска по прямой. Карта осталась на Прихопёрье.');return;}
    closeMapShare();
    $('map-share-url').value='';
    locationSession=true;
    if(!map.setLocation(point)){locationSession=false;finish('Не удалось показать положение.');return;}
    $('map-share-view').disabled=true;
    $('map-nearby-toggle').hidden=false;
    $('map-locate').querySelector('span').textContent='Обновить положение';
    finish('Вы на карте. Точность определения: около '+Math.ceil(point.accuracy)+' м. Расстояния до мест — по прямой.');
  },error=>{
    if(error.code===1)finish('Доступ к местоположению не разрешён. Можно продолжить пользоваться картой без него.');
    else if(error.code===3)finish('Не удалось определить положение вовремя. Попробуйте ещё раз.');
    else finish('Местоположение недоступно. Проверьте настройки устройства.');
  },{enableHighAccuracy:false,timeout:12000,maximumAge:0});
});
window.addEventListener('pagehide',()=>clearVisitorLocation());

function closeMapShare(restoreFocus=false) {
  $('map-share-box').hidden=true;
  $('map-share-view').setAttribute('aria-expanded','false');
  if(restoreFocus) $('map-share-view').focus({preventScroll:true});
}
function mapShareUrl() {
  if(locationSession) return '';
  const snapshot=map.snapshot();
  const encoded=encodeMapView(snapshot);
  if(!encoded) return '';
  const url=filterUrl();
  for(const name of ['place','route','trip','move','round']) url.searchParams.delete(name);
  url.searchParams.set('view','map');
  url.searchParams.set('mapview',encoded);
  url.hash='catalog';
  return url.href;
}
$('map-share-view').addEventListener('click',()=>{
  if(locationSession||state.tripOnly||state.savedOnly||state.view!=='map') return;
  if(!$('map-share-box').hidden){closeMapShare(true);return;}
  const href=mapShareUrl();
  if(!href) return;
  $('map-share-url').value=href;
  $('map-share-status').textContent='Ссылка содержит состояние карты на момент открытия.';
  $('map-share-box').hidden=false;
  $('map-share-view').setAttribute('aria-expanded','true');
  $('map-share-url').focus({preventScroll:true});
  $('map-share-url').select();
});
$('map-share-copy').addEventListener('click',async()=>{
  const field=$('map-share-url');
  // Capture the current view at copy time, including changes while this panel was open.
  const href=mapShareUrl();
  if(!href) return;
  field.value=href;
  try {
    await navigator.clipboard.writeText(href);
    $('map-share-status').textContent='Ссылка скопирована.';
  } catch {
    field.focus({preventScroll:true});field.select();
    $('map-share-status').textContent='Скопируйте выделенную ссылку вручную.';
  }
});
$('map-share-close').addEventListener('click',()=>closeMapShare(true));

const incoming = readSharedTrip(new URLSearchParams(location.search), placeById);
if (incoming.places.length) {
  $('planner-disclosure').open = true;
  $('incoming-trip-stops').innerHTML = incoming.places.map(place => '<li>' +
    linkPlace(place, html(place.name)) + visitHoldNote(place) + '</li>').join('');
  $('incoming-trip-round').hidden=!incoming.roundTrip;
  $('incoming-trip').hidden = false;
}

function closeIncoming() {
  const url = new URL(location.href);
  url.searchParams.delete('trip');
  url.searchParams.delete('move');
  url.searchParams.delete('round');
  history.replaceState(history.state, '', url);
  $('incoming-trip').hidden = true;
  $('planner-title').focus({ preventScroll: true });
}

$('incoming-trip-add').addEventListener('click', () => {
  const before = trip.places().length;
  trip.add(incoming.places.map(place => place.id));
  if (!before) {
    trip.setRoundTrip(incoming.roundTrip);
    $('trip-mode').value = incoming.mode;
  }
  closeIncoming();
  updateTrip();
  if (!trip.draftIsStored()) notify('Изменение маршрута действует до обновления страницы. План можно скопировать.');
  else notify(trip.places().length > before ? 'Остановки добавлены в ваш маршрут' : 'Все остановки уже есть в вашем маршруте');
});
$('incoming-trip-close').addEventListener('click', closeIncoming);
$('saved-nav').addEventListener('click', () => {
  const show = !state.savedOnly;
  clearFilters();
  state.savedOnly = show;
  showView('list', true);
});
$('open-map').addEventListener('click', () => showView('map', true));
$('list-view').addEventListener('click', () => showView('list'));
$('map-view').addEventListener('click', () => showView('map'));
$('map-trip-build').addEventListener('click', () => buildRoad($('trip-mode').value));
$('reset-filters').addEventListener('click', resetFilters);
$('exit-itinerary').addEventListener('click', () => {
  clearFilters();
  refreshCatalog();
  $('catalog-title').focus({ preventScroll: true });
});
function switchMapProvider(id,consent=false){
  if(map.selectProvider(id,consent)){syncMapLayerButtons(map.snapshot());return true;}
  return false;
}
const yandexControl = $('layer-yandex');
const yandexConsent = $('map-yandex-consent');
function showYandexConsent(show) {
  yandexConsent.hidden = !show;
  yandexControl.setAttribute('aria-expanded', String(show));
}
$('layer-roads').addEventListener('click',()=>{showYandexConsent(false);switchMapProvider('osm-standard');});
$('layer-scheme').addEventListener('click',()=>{showYandexConsent(false);switchMapProvider('scheme');});
if(map.yandexAvailable()){
  const logo=$('map-yandex-attribution').querySelector('[data-yandex-logo]');
  logo.addEventListener('load',()=>{yandexControl.hidden=false;},{once:true});
  logo.src='/media/yandex-tiles-logo-ru.svg';
}
yandexControl.addEventListener('click',()=>{
  if(yandexControl.hidden||map.snapshot().provider==='yandex-tiles')return;
  showYandexConsent(true);
  $('map-yandex-accept').focus({preventScroll:true});
});
$('map-yandex-decline').addEventListener('click',()=>{
  showYandexConsent(false);
  yandexControl.focus({preventScroll:true});
});
yandexConsent.addEventListener('keydown', event => {
  if(event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  showYandexConsent(false);
  yandexControl.focus({preventScroll:true});
});
$('map-yandex-accept').addEventListener('click',()=>{
  if(!yandexControl.hidden&&!yandexConsent.hidden&&switchMapProvider('yandex-tiles',true)){
    showYandexConsent(false);
    yandexControl.focus({preventScroll:true});
  }
});
$('empty-reset').addEventListener('click', resetFilters);
$('more').addEventListener('click', () => {
  const oldLimit = state.limit;
  state.limit += pageSize;
  render();
  $('card-grid').children[oldLimit]?.querySelector('h3 a')?.focus({ preventScroll: false });
});
$('zoom-in').addEventListener('click', () => map.zoom(1.4));
$('zoom-out').addEventListener('click', () => map.zoom(1 / 1.4));
$('zoom-reset').addEventListener('click', () => map.reset());
$('detail-close').addEventListener('click', closeDetail);
detail.addEventListener('cancel', event => { event.preventDefault(); closeDetail(); });
detail.addEventListener('click', event => {
  if (event.target === detail) {
    const rect = detail.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeDetail();
  }
});
function revealHomeSection() {
  const target = document.getElementById(location.hash.slice(1));
  const disclosure = target?.closest('details.home-disclosure');
  if (disclosure && !disclosure.open) {
    disclosure.open = true;
    target.scrollIntoView({block:'start'});
  }
}
window.addEventListener('hashchange', revealHomeSection);
window.addEventListener('popstate', () => { revealHomeSection(); renderDetailFromUrl(); });
function syncPageLists() {
  restoreTripMode();
  renderTripLibrary();
  expenses.reload();
  dayPlan.reload();
  timeBudget.reload();
  saved = new Set(readIds(() => localStorage, bookmarkKey).filter(id => placeById.has(id)));
  trip.reload();
  eventPlanner.refresh();
  renderEndpointControls();
  tripView.render();
  resetRoad();
  if (state.tripOnly && !trip.places().length) clearFilters();
  render();
  if(timeDialog.open)renderTimeStops();
}
window.addEventListener('storage', event => {
  if(event.key===tripEventKey){eventPlanner.refresh();renderPrintPlan();return;}
  if(event.key===expenseKey){expenses.reload();renderExpenseFields();renderExpenseSummary();renderPrintPlan();return;}
  if(event.key===libraryKey){renderTripLibrary();return;}
  if(event.key===tripModeKey){syncPageLists();return;}
  if(event.key===dayPlanKey){dayPlan.reload();eventPlanner.refresh();renderDays();renderReadiness();renderPrintPlan();return;}
  if(event.key===timeKey){timeBudget.reload();renderTimeSummary();if(timeDialog.open)renderTimeStops();return;}
  if ([bookmarkKey, stopKey, roundTripKey].includes(event.key)) syncPageLists();
});
window.addEventListener('pageshow', event => {
  if (event.persisted) { syncPageLists(); restoreMapHistory(); }
});
$('map-preview').addEventListener('click',event=>{
  if(event.target.closest('a[href^="/mesta/"]')) rememberMap(map.snapshot());
});
tripView.render();
eventPlanner.refresh();
renderEndpointControls();
renderTripLibrary();
render();
if(incomingMapView && state.view==='map' && !state.tripOnly && !state.savedOnly && map.restore(incomingMapView)){
  syncMapLayerButtons(map.snapshot());
  rememberMap(map.snapshot());
} else if(state.view==='map' && incomingMapPlace && map.focusPlace(incomingMapPlace)){
  const title = $('map-preview').querySelector('h3 a');
  title.focus({preventScroll:true});
  title.scrollIntoView({block:'center'});
} else restoreMapHistory();
revealHomeSection();
renderDetailFromUrl();
