import data from './data/public-place-context.js?v=leisure-1';
import { eligibleLodging, featureDefinitions, recordedFeatures } from './features.js?v=leisure-1';
import { guideDate, guideText } from './collection-content.js';
import { readIds, writeIds } from './trip.js?v=geo-2';

const lodging = data.places.filter(place => eligibleLodging(place));
const byId = new Map(lodging.map(place => [place.id, place]));
const storageKey = 'prikhoperye100.comparison.v1';
const getStorage = () => localStorage;
const limit = 3;
const collator = new Intl.Collator('ru-RU');
const distance = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const criteria = [
  'food', 'parking', 'free_parking', 'pool', 'sauna', 'kitchen', 'playground',
  'pets_allowed', 'day_visit', 'own_tent', 'permit_required',
];

const form = document.getElementById('comparison-form');
const select = document.getElementById('comparison-place');
const button = form.querySelector('button');
const feedback = document.getElementById('comparison-feedback');
const chosen = document.getElementById('comparison-places');
const section = document.getElementById('comparison-section');
const conditions = document.getElementById('comparison-conditions');
let ids = savedIds();

function savedIds() {
  return readIds(getStorage, storageKey).filter(id => byId.has(id)).slice(0, limit);
}

function placeSummary(place) {
  const location = [...new Set([place.locality, place.region])].join(' · ');
  const away = Number.isFinite(place.distanceKm)
    ? distance.format(place.distanceKm) + ' км от Борисоглебска по прямой' +
      (place.precision === 'locality' ? ' до населённого пункта' : '')
    : 'Расстояние уточняется';
  const approach = place.navigable === false ? '<p class="comparison-distance">Точный вход или подъезд уточняйте.</p>' : '';
  return '<li class="comparison-place"><h2><a href="' + guideText(place.path) + '">' + guideText(place.name) +
    '</a></h2><p>' + guideText(data.lodgingTypes[place.lodgingType] || (place.category === 'leisure' ? 'Отдых с возможностью ночлега' : 'Ночлег')) + '</p><p>' + guideText(location) +
    '</p><p class="comparison-distance">' + guideText(away) + '</p>' + approach + '<button class="text-button" type="button" data-remove="' +
    guideText(place.id) + '" aria-label="' + guideText('Убрать из сравнения: ' + place.name) + '">Убрать</button></li>';
}

function valueFor(place, record) {
  if (!record) return '<span class="comparison-state neutral">Не подтверждено</span>';
  const label = record.state === 'stale' ? 'Требует сверки' : record.state === 'historical' ? 'Исторические сведения' :
    record.condition ? 'Есть условия' : record.value ? 'Есть' : 'Нет';
  const tone = record.state !== 'reported' ? 'neutral' : record.condition ? 'conditional' : record.value ? 'yes' : 'no';
  const note = record.condition ? '<div>' + guideText(record.condition) + '</div>' : '';
  const date = record.evidence.checked;
  const href = guideText(place.path + '#evidence-' + record.evidence.source);
  return '<span class="comparison-state ' + tone + '">' + label + '</span>' + note +
    '<small><a href="' + href + '">Источник · ' + guideDate(date) + '</a></small>';
}

function refresh(message) {
  const places = ids.map(id => byId.get(id));
  const options = lodging.filter(place => !ids.includes(place.id))
    .sort((a, b) => collator.compare(a.locality, b.locality) || collator.compare(a.name, b.name));
  select.replaceChildren(new Option('Выберите место', ''), ...options.map(place =>
    new Option(place.name + ' · ' + place.locality, place.id)));
  select.disabled = button.disabled = ids.length >= limit || !options.length;
  feedback.textContent = message || (ids.length
    ? 'Выбрано ' + ids.length + ' из ' + limit + '.'
    : 'Добавьте место из списка или начните с его карточки.');
  chosen.innerHTML = places.map(placeSummary).join('');
  section.hidden = !places.length;
  const byPlace = places.map(place => new Map(recordedFeatures(place).map(record => [record.key, record])));
  const available = criteria.filter(key => byPlace.some(records => records.has(key)));
  conditions.innerHTML = available.length ? available.map(key =>
    '<section class="comparison-metric"><h3>' + guideText(featureDefinitions[key].label) + '</h3><dl>' +
    places.map((place, i) => '<div><dt>' + guideText(place.name) + '</dt><dd>' + valueFor(place, byPlace[i].get(key)) +
      '</dd></div>').join('') + '</dl></section>').join('') :
    '<p>Условия этих мест ещё требуют сверки. Откройте карточку, чтобы посмотреть контакты и источники.</p>';
}

function add(id) {
  if (!byId.has(id) || ids.includes(id)) return false;
  if (ids.length >= limit) {
    refresh('Выбрано три места. Уберите одно, чтобы добавить новое.');
    return false;
  }
  ids.push(id);
  const saved = writeIds(getStorage, storageKey, ids);
  refresh(saved ? 'Добавлено. Выбрано ' + ids.length + ' из ' + limit + '.' : 'Место добавлено до закрытия страницы.');
  return true;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  if (add(select.value) && select.disabled) chosen.querySelector('button')?.focus();
});

chosen.addEventListener('click', event => {
  const control = event.target.closest('[data-remove]');
  if (!control) return;
  ids = ids.filter(id => id !== control.dataset.remove);
  writeIds(getStorage, storageKey, ids);
  refresh(ids.length ? 'Место убрано. Выбрано ' + ids.length + ' из ' + limit + '.' : 'Список пуст. Выберите место для сравнения.');
  select.focus();
});

window.addEventListener('storage', event => {
  if (event.key === storageKey) {
    ids = savedIds();
    refresh();
  }
});

form.hidden = false;
refresh();
const incoming = new URL(location.href);
const id = incoming.searchParams.get('add');
if (id !== null) {
  add(id);
  incoming.searchParams.delete('add');
  history.replaceState(history.state, '', incoming);
}
