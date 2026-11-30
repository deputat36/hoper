import publicPlaces from './data/public-place-context.js';
import { guideDate, publicCollection } from './collection-content.js';

const section = document.querySelector('[data-collection]');
const list = document.getElementById('collection-results');
const status = document.getElementById('collection-status');
const plural = new Intl.PluralRules('ru-RU');
const nouns = { one: 'место', few: 'места', many: 'мест', other: 'места' };

function refresh() {
  if (!section || !list || !status) return;
  const { entries, html, asOf } = publicCollection(publicPlaces.places, section.dataset.collection);
  list.innerHTML = html;
  status.textContent = entries.length
    ? entries.length + ' ' + nouns[plural.select(entries.length)] + ' по данным на ' + guideDate(asOf) + '. Перед визитом уточните условия.'
    : 'Сейчас нет мест с непросроченным подтверждением этого условия. Посмотрите общий каталог или предложите уточнение.';
}

refresh();
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
