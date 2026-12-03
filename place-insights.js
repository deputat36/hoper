import { recordedFeatures } from './features.js?v=insights-v1';
import { buildCollections } from './collections.js?v=insights-v1';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const labels = { permit_required:['Не требуется','Требуется'], pets_allowed:['Не разрешено','Разрешено'],
  fishing_allowed:['Не разрешена','Разрешена'], free_entry:['Нет','Да'] };
const formatNumber = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3});
function valueLabel(item) {
  if (typeof item.recordedValue === 'boolean') return labels[item.key]?.[Number(item.recordedValue)] ?? (item.recordedValue ? 'Есть' : 'Нет');
  return formatNumber.format(item.recordedValue) + (item.unit ? ' '+item.unit : '');
}
function dateLabel(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split('-').reverse().join('.') : 'Дата не указана';
}
export function placeInsights(place, options = {}) {
  const facts = recordedFeatures(place, options);
  const current = facts.filter(f => f.state === 'reported');
  const older = facts.filter(f => f.state !== 'reported');
  const tips = [];
  const permit = facts.find(f=>f.key==='permit_required' && f.recordedValue===true);
  if (permit) tips.push(permit.state==='reported' ?
    'Перед посещением оформите разрешение у ответственной организации.' :
    'Ранее требовалось разрешение. Уточните действующие правила до поездки.');
  if (current.some(f=>f.key==='day_visit' && f.recordedValue===true))
    tips.push('Дневное посещение предусмотрено источником; тариф и свободные места уточняйте на выбранную дату.');
  if (current.some(f=>f.key==='own_tent' && f.recordedValue===true))
    tips.push('Уточните правила ночёвки, въезда и разведения огня; наличие места не гарантировано.');
  // Single-place evaluation: only published rules whose threshold is one.
  // No counts are displayed here, and links use the same catalogue predicate.
  const collections = buildCollections([place], options).filter(c=>c.minResults===1);
  return {current,older,tips,collections};
}
export function renderPlaceInsights(place, { asOf, mode = 'page', dataset } = {}) {
  const model = placeInsights(place,{asOf,dataset});
  if (!model.current.length && !model.older.length) return '';
  const heading = mode==='page' ? 'h2' : 'h3';
  const titleId = mode==='page' ? 'insights-h' : 'detail-insights-h';
  const sourceBase = mode==='page' ? '' : place.path;
  const rows = items => '<dl class="insight-facts">'+items.map(item=>{
    const old = item.state !== 'reported';
    const label = old ? (item.state==='historical'?'Историческое сведение':'Требует повторной проверки') : valueLabel(item);
    const previous = old ? '<span class="insight-previous">Ранее по источнику: '+esc(valueLabel(item))+(item.observedPeriod?' · '+esc(item.observedPeriod):'')+'</span>' : '';
    const condition = !old && item.condition ? '<span class="insight-condition">'+esc(item.condition)+'</span>' : '';
    const href = (sourceBase ?? '')+'#evidence-'+item.evidence.source;
    return '<div class="insight-fact"><dt>'+esc(item.label)+'</dt><dd><strong>'+esc(label)+'</strong>'+previous+condition+
      '<small>Источник сверен <time datetime="'+esc(item.evidence.checked)+'">'+esc(dateLabel(item.evidence.checked))+'</time> · <a href="'+esc(href)+'">Источник</a></small></dd></div>';
  }).join('')+'</dl>';
  const tips = model.tips.length ? '<ul class="insight-tips">'+model.tips.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>' : '';
  const links = model.collections.length ? '<div class="insight-collections"><p>Найти места с похожими условиями</p><ul>'+
    model.collections.map(c=>'<li><a href="'+esc(c.href)+'">'+esc(c.title)+'</a></li>').join('')+'</ul></div>' : '';
  const old = model.older.length ? '<details class="insight-older"'+(!model.current.length?' open':'')+'><summary>Сведения прошлых периодов ('+model.older.length+')</summary>'+rows(model.older)+'</details>' : '';
  return '<section class="place-insights'+(mode==='page'?' guide-section':'')+'" aria-labelledby="'+titleId+'"'+
    (mode==='page'?' data-place-insights="'+esc(place.id)+'" data-category="'+esc(place.category)+'" data-distance-km="'+(Number.isFinite(place.distanceKm)?esc(place.distanceKm):'')+'"':'')+
    '><'+heading+' id="'+titleId+'">Условия и удобства</'+heading+'>'+
    '<p class="insight-note">Сведения источников на указанные даты, не гарантия доступности сегодня. Перед визитом уточняйте условия.</p>'+
    tips+(model.current.length?rows(model.current):'')+old+links+'</section>';
}
