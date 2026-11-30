import { buildCollections, collectionDefinitions } from './collections.js?v=insights-v1';
import { featureKeys, featureState } from './features.js?v=insights-v1';

export const guideText = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
export const guideDate = value => value.split('-').reverse().join('.');

// Counts are generated from published, explicitly linked videos.
export function guideVideoLink(place,count=place.videoCount){
  if(!Number.isSafeInteger(count)||count<=0||typeof place.path!=='string'||!/^\/(?:mesta|marshruty)\/[a-z0-9-]+\/$/.test(place.path))return '';
  return '<p class="guide-video-link"><a href="'+guideText(place.path+'#videos-h')+'">'+(count===1?'Смотреть видео':'Видео: '+count)+'</a></p>';
}

export function publicCollection(places, id, options = {}) {
  const definition = collectionDefinitions.find(collection => collection.id === id);
  if (!definition) throw new Error('Unknown public collection: ' + id);
  const asOf = options.asOf ?? new Date().toISOString().slice(0, 10);
  const rule = buildCollections(places, { asOf }, [definition])[0];
  const ids = new Set(rule?.ids);
  const keys = featureKeys(definition.feature, definition.category);
  const entries = places.filter(place => ids.has(place.id));
  const html = entries.map(place => {
    const location = [...new Set([place.locality, place.region])].join(' · ');
    const evidence = keys.map(key => {
      const { text, checked, source } = featureState(place.id, key, { asOf }).evidence;
      const link = guideText(place.path + '#evidence-' + source);
      return '<p>' + guideText(text) + '</p><p><small>Сверено <time datetime="' + checked + '">' +
        guideDate(checked) + '</time> · <a href="' + link + '">Источник в карточке</a></small></p>';
    }).join('');
    return '<li class="guide-list-item" data-place-id="' + guideText(place.id) + '"><div><h3><a href="' +
      guideText(place.path) + '">' + guideText(place.name) + '</a></h3><p>' + guideText(location) +
      '</p>' + evidence + guideVideoLink(place) + '</div></li>';
  }).join('\n');
  return { entries, html, asOf };
}
