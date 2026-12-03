export const stopKey = 'prikhoperye100.trip.v1';
export const roundTripKey = 'prikhoperye100.trip.round.v1';
export const bookmarkKey = 'prikhoperye100.saved.v1';
export const sharedTripLimit = 40;

export function readIds(getStorage, key) {
  try {
    const value = JSON.parse(getStorage().getItem(key) || '[]');
    if (Array.isArray(value)) return [...new Set(value.filter(id => typeof id === 'string'))];
  } catch {
    // The catalog also works without browser storage.
  }
  return [];
}

export function writeIds(getStorage, key, ids) {
  try {
    getStorage().setItem(key, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

export function createTrip(places, getStorage) {
  const byId = new Map(places.map(place => [place.id, place]));
  const storedIds = () => readIds(getStorage, stopKey).filter(id => byId.has(id));
  let ids = storedIds();
  let draftStored = true;
  const storedRound=()=>{try{return getStorage().getItem(roundTripKey)==='1';}catch{return false;}};
  let roundTrip=ids.length>1&&storedRound();
  function setRoundTrip(value){roundTrip=Boolean(value)&&ids.length>1;try{getStorage().setItem(roundTripKey,roundTrip?'1':'0');}catch{}}

  function save() {
    draftStored = writeIds(getStorage, stopKey, ids);
  }

  return {
    has(id) { return ids.includes(id); },
    draftIsStored() { return draftStored; },
    reload() { ids = storedIds(); roundTrip=ids.length>1&&storedRound(); draftStored=true; },
    isRoundTrip(){return roundTrip;},
    setRoundTrip,
    places() { return ids.map(id => byId.get(id)); },
    add(list) {
      const added = list.filter(id => byId.has(id) && !ids.includes(id));
      if (added.length) {
        ids = [...ids, ...new Set(added)];
        save();
      }
    },
    remove(id) {
      ids = ids.filter(value => value !== id);
      if(ids.length<2) setRoundTrip(false);
      save();
    },
    setEndpoint(id, end=false){
      if(!ids.includes(id)) return false;
      const remaining=ids.filter(value=>value!==id);
      ids=end?[...remaining,id]:[id,...remaining];save();return true;
    },
    reorder(next, expected) {
      // Reject stale previews and any change to the set of stops.
      if(!Array.isArray(next)||!Array.isArray(expected)||
        expected.length!==ids.length||expected.some((id,i)=>id!==ids[i])||
        next.length!==ids.length||new Set(next).size!==ids.length||
        next.some(id=>!ids.includes(id))) return false;
      ids=[...next];save();return true;
    },
    move(id, offset) {
      const index = ids.indexOf(id);
      const target = index + offset;
      if (index < 0 || target < 0 || target >= ids.length) return;
      [ids[index], ids[target]] = [ids[target], ids[index]];
      save();
    }
  };
}

export function hasMapPoint(place) {
  return (place.precision === 'place' || place.precision === 'locality') &&
    Number.isFinite(place.lat) && Math.abs(place.lat) <= 90 &&
    Number.isFinite(place.lon) && Math.abs(place.lon) <= 180 &&
    (place.lat !== 0 || place.lon !== 0);
}

export function canNavigate(place) {
  if (place.precision !== 'place' || place.nav === false || place.access === 'restricted' ||
    !hasMapPoint(place)) return false;
  return place.nav === true || place.access !== 'verify';
}

export function navigationLabel(place) {
  if (canNavigate(place)) return 'Точка для навигатора';
  if (!hasMapPoint(place)) return 'Точная метка неизвестна';
  if (place.access === 'restricted') return 'Особый режим посещения';
  if (place.precision === 'locality') return 'Ориентир по населённому пункту';
  return 'Вход или подъезд уточняется';
}

export function placeMapUrl(place) {
  const query = canNavigate(place)
    ? place.lat + ', ' + place.lon
    : [place.locality, place.region, place.access === 'restricted' || place.nav === false ? '' : (place.address || place.name)].filter(Boolean).join(', ');
  const url = new URL('https://yandex.ru/maps/');
  url.searchParams.set('text', query);
  return url.href;
}

export function routeInYandex(ordered, mode = 'auto', roundTrip=false) {
  const eligible = ordered.filter(canNavigate);
  const coordinates = routePoints(ordered,roundTrip).map(point => point.lat + ',' + point.lon);
  if (new Set(coordinates).size < 2) return { url: '', count: eligible.length, tooLong: false };
  const url = new URL('https://yandex.ru/maps/');
  url.searchParams.set('mode', 'routes');
  url.searchParams.set('rtext', coordinates.join('~'));
  url.searchParams.set('rtt', mode === 'pd' ? 'pd' : 'auto');
  const tooLong = url.href.length > 1900;
  return { url: tooLong ? '' : url.href, count: eligible.length, tooLong };
}

function uniqueConsecutivePoints(places) {
  return places.filter((p, i, points) => i === 0 || p.lat !== points[i - 1].lat || p.lon !== points[i - 1].lon);
}

export function routePoints(ordered,roundTrip=false) {
  if(roundTrip&&(!ordered.length||!canNavigate(ordered[0]))) return [];
  const points=uniqueConsecutivePoints(ordered.filter(canNavigate));
  if(roundTrip&&points.length>1){
    const first=points[0],last=points.at(-1);
    if(first.lat!==last.lat||first.lon!==last.lon) points.push(first);
  }
  return points;
}

export function routeIn2Gis(ordered, mode, roundTrip=false) {
  if(roundTrip) return '';
  const points = routePoints(ordered);
  if (points.length !== 2) return '';
  const tab = mode === 'pd' ? 'pedestrian' : 'car';
  return 'https://2gis.ru/directions/tab/' + tab + '/points/' + points.map(p => p.lon + ',' + p.lat).join('|');
}

export function tripText(places,roundTrip=false) {
  const stops = places.map((place, index) => [
    (index + 1) + '. ' + place.name,
    [place.locality, place.region, place.address].filter(Boolean).join(', '),
    canNavigate(place) ? placeMapUrl(place) : place.visit
  ].join('\n'));
  return ['Маршрут по Прихопёрью', ...stops,...(roundTrip&&places.length?['Возвращение: '+places[0].name]:[])].join('\n\n');
}

export function tripShareUrl(places, mode, origin,roundTrip=false) {
  if (!places.length || places.length > sharedTripLimit) return '';
  const url = new URL('/#planner', origin);
  url.searchParams.set('trip', places.map(place => place.id).join(','));
  if (mode === 'pd') url.searchParams.set('move', 'pd');
  if(roundTrip&&places.length>1) url.searchParams.set('round','1');
  return url.href;
}

export function readSharedTrip(params, byId) {
  const parts = (params.get('trip') || '').split(',', sharedTripLimit + 1);
  if (parts.length > sharedTripLimit) return { places: [], mode: 'auto' };
  return {
    places: [...new Set(parts)].filter(id => byId.has(id)).map(id => byId.get(id)),
    mode: params.get('move') === 'pd' ? 'pd' : 'auto', roundTrip:params.get('round')==='1'
  };
}
