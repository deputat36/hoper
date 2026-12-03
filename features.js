import data from './data/place-features.js';

export const featureDefinitions = data.definitions;
const day = 86400000;
const parseDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value ? time : NaN;
};

export function featureState(id, key, { asOf = new Date().toISOString().slice(0,10), dataset = data } = {}) {
  const definition = dataset.definitions[key], record = dataset.records[id]?.[key];
  if (!definition || !record) return { state: 'unknown', value: null };
  if (record.status === 'historical') return { state: 'historical', value: null };
  const age = (parseDate(asOf) - parseDate(record.evidence.checked)) / day;
  if (record.status !== 'reported' || !Number.isFinite(age) || age < 0 || age > definition.maxAgeDays)
    return { state: 'stale', value: null };
  // 'reported' = documented in editorial source, not a real-time guarantee.
  return { state: 'reported', value: record.value, evidence: record.evidence,
    ...(record.condition ? { condition: record.condition } : {}) };
}

export function matchesFeatures(place, required, options) {
  const dataset = options?.dataset ?? data;
  return Object.entries(required).every(([key, value]) => {
    const definition = dataset.definitions[key];
    if (!definition || definition.categories && !definition.categories.includes(place.category)) return false;
    const result = featureState(place.id, key, options);
    return result.state === 'reported' && result.value === value;
  });
}

export function eligibleLodging(place, options) {
  return place.category === 'stay' || matchesFeatures(place, {lodging_available: true}, options);
}

export function availableFeatures(places, options) {
  const dataset = options?.dataset ?? data;
  return Object.entries(dataset.definitions)
    .filter(([, definition]) => definition.type === 'boolean')
    .map(([key, definition]) => ({ key, label: definition.label, count: places.filter(place => matchesFeatures(place, { [key]: true }, options)).length }))
    .filter(item => item.count > 0);
}

/** Validate shape, source snapshots and exact editorial text. A changed source
 * or fact requires deliberate review of the structured projection. */
export function validateFeatures(catalog, visits, dataset = data) {
  if (dataset.schemaVersion !== 1) throw Error('Unsupported feature schema');
  const places = new Map(catalog.places.map(p => [p.id,p]));
  const categories = new Set(catalog.places.map(p => p.category));
  let count = 0;
  for (const [key, d] of Object.entries(dataset.definitions)) {
    if (!/^[a-z][a-z0-9_]*$/.test(key) || !d.label || !d.group ||
        !['boolean','number','integer'].includes(d.type) || !Number.isInteger(d.maxAgeDays) || d.maxAgeDays < 1 ||
        (d.categories && (!Array.isArray(d.categories) || !d.categories.length || d.categories.some(c => !categories.has(c)))) ||
        (d.type !== 'boolean' && (!Number.isFinite(d.min) || !Number.isFinite(d.max) || d.min > d.max || !d.unit)))
      throw Error('Invalid feature definition: ' + key);
  }
  for (const [id, features] of Object.entries(dataset.records)) {
    const place = places.get(id);
    if (!place) throw Error('Unknown feature place: ' + id);
    for (const [key, record] of Object.entries(features)) {
      const d = dataset.definitions[key], e = record.evidence;
      const label = id + '/' + key;
      if (!d || d.categories && !d.categories.includes(place.category) || !['reported','historical'].includes(record.status))
        throw Error('Invalid feature assignment: ' + label);
      const value = record.value;
      if (d.type === 'boolean' ? typeof value !== 'boolean' :
          !Number.isFinite(value) || value < d.min || value > d.max || d.type === 'integer' && !Number.isInteger(value))
        throw Error('Invalid feature value: ' + label);
      const fact = visits.places[id]?.facts?.[e?.fact], source = visits.sources[e?.source];
      if (!fact || !source || fact.source !== e.source || fact.text !== e.text || source.checked !== e.checked || !Number.isFinite(parseDate(e.checked)))
        throw Error('Feature evidence changed or missing: ' + label);
      if (Object.hasOwn(record, 'condition') && (value !== true || typeof record.condition !== 'string' ||
          !record.condition.trim() || !e.text.includes(record.condition)))
        throw Error('Feature condition requires exact source text: ' + label);
      count++;
    }
  }
  return count;
}

// Canonical, backward-compatible URL representation: feature=pool,sauna.
export function featureKeys(value, category = 'all', dataset = data) {
  return [...new Set(String(value ?? '').split(',').map(key => key.trim()))]
    .filter(key => Object.hasOwn(dataset.definitions, key) &&
      dataset.definitions[key].type === 'boolean' &&
      (category === 'all' || !dataset.definitions[key].categories || dataset.definitions[key].categories.includes(category)))
    .sort();
}

export function featureRequirements(value, category = 'all', dataset = data) {
  return Object.fromEntries(featureKeys(value, category, dataset).map(key => [key, true]));
}

// Expose recorded values separately from their freshness. Unknown fields are omitted.
export function recordedFeatures(place, options = {}) {
  const dataset = options.dataset ?? data;
  return Object.entries(dataset.records[place.id] ?? {}).map(([key, record]) => {
    const definition = dataset.definitions[key];
    if (!definition || definition.categories && !definition.categories.includes(place.category)) return null;
    return { key, label: definition.label, unit: definition.unit, recordedValue: record.value,
      evidence: record.evidence, observedPeriod: record.observedPeriod, ...featureState(place.id, key, options) };
  }).filter(Boolean);
}
