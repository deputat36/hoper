import { featureKeys, featureRequirements, matchesFeatures } from './features.js?v=insights-v1';

export const collectionDefinitions = [
  {"id":"day-visit","title":"Отдых без ночёвки","description":"Дневное посещение предусмотрено по опубликованным условиям.","feature":"day_visit","category":"all","icon":"leisure","minResults":1},
  {
    "id": "pool",
    "title": "Отдых с бассейном",
    "description": "Бассейн указан в источнике.",
    "feature": "pool",
    "category": "all",
    "icon": "leisure",
    "minResults": 1
  },
  {
    "id": "bath",
    "title": "Банный отдых",
    "description": "Места с баней; условия визита уточняйте.",
    "feature": "sauna",
    "category": "all",
    "icon": "leisure",
    "minResults": 1
  },
  {
    "id": "spa-pool",
    "title": "Хамам с бассейном",
    "description": "Оба условия указаны в источниках.",
    "feature": "hammam,pool",
    "category": "all",
    "icon": "leisure",
    "minResults": 1
  },
  {
    "id": "camp",
    "title": "Со своей палаткой",
    "description": "Оборудованные места для своей палатки.",
    "feature": "own_tent",
    "category": "stay",
    "icon": "stay",
    "minResults": 1
  },
  {
    "id": "guided",
    "title": "Места с экскурсиями",
    "description": "Экскурсии по опубликованным сведениям.",
    "feature": "guided_tours",
    "category": "museums",
    "icon": "museums",
    "minResults": 1
  },
  {
    "id": "parking",
    "title": "Места с парковкой",
    "description": "Парковка указана в источнике.",
    "feature": "parking",
    "category": "all",
    "icon": "pin",
    "minResults": 1
  },
  {
    "id": "food",
    "title": "С питанием на месте",
    "description": "Возможность питания по сведениям источников.",
    "feature": "food",
    "category": "all",
    "icon": "compass",
    "minResults": 1
  },
  {
    "id": "family-play",
    "title": "Детские площадки",
    "description": "Актуальные сведения об игровой инфраструктуре.",
    "feature": "playground",
    "category": "leisure",
    "icon": "leisure",
    "minResults": 1
  }
];

export function validateCollections(catalog, definitions = collectionDefinitions) {
  const ids = new Set(), categories = new Set(catalog.places.map(p => p.category));
  for (const c of definitions) {
    if (!/^[a-z0-9-]+$/.test(c.id) || ids.has(c.id) || !c.title?.trim() || !c.description?.trim() ||
        (c.category !== 'all' && !categories.has(c.category)) ||
        !Number.isInteger(c.minResults) || c.minResults < 1 ||
        !['leisure','stay','museums','pin','compass'].includes(c.icon))
      throw Error('Invalid collection: ' + c.id);
    const terms = String(c.feature).split(',');
    const valid = featureKeys(c.feature, c.category);
    if (!valid.length || valid.length !== terms.length || terms.some(key => !valid.includes(key)))
      throw Error('Invalid collection features: ' + c.id);
    ids.add(c.id);
  }
}

export function buildCollections(places, options = {}, definitions = collectionDefinitions) {
  return definitions.map(c => {
    const keys = featureKeys(c.feature,c.category);
    const required = featureRequirements(c.feature,c.category);
    const results = keys.length && keys.length === String(c.feature).split(',').length ?
      places.filter(p => (c.category === 'all' || p.category === c.category) &&
        (Number.isFinite(p.distanceKm) ? p.distanceKm <= 100 : true) && matchesFeatures(p,required,options)) : [];
    const href = '/?' + (c.category === 'all' ? '' : 'cat=' + encodeURIComponent(c.category) + '&') +
      'feature=' + encodeURIComponent(keys.join(',')) + '#catalog';
    return { ...c, count:results.length, ids:results.map(p=>p.id), href };
  }).filter(c => c.count >= c.minResults);
}
