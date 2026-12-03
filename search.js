const queryFillers = new Set('где куда когда что посмотреть посещение сходить съездить поехать пойти недалеко рядом возле в во на из от до для с со по и как можно есть добраться находится находиться расположен расположена располагается достопримечательности поставить'.split(' '));
const wordPrefixes = /^(?:борисоглебск|новохоперск|урюпинск|балашов|музе(?=[йеяию])|дет(?=ьми$|ей$)|экскурси|выходн|экотроп|хоп(?=ер|р)|палат(?=к|оч)|кемпинг|гостиниц|лошад|бассейн|отдых|старинн|храм|прокат)/u;
const latin = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's',
  т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function normalize(value) {
  return String(value ?? '').toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function words(value) {
  return normalize(value).split(' ').filter(Boolean);
}

function transliterate(word) {
  return word.replace(/[а-я]/gu, char => latin[char]);
}

export function queryTerms(value) {
  const query = normalize(value).replace(/(^| )за (?:один )?день(?= |$)/gu, '$1');
  const tokens = query.split(' ').filter(word => word && !queryFillers.has(word));
  const horseback = tokens.some(word => word.startsWith('лошад'));
  return [...new Set(tokens.filter(word => !horseback || !['покататься', 'покатать'].includes(word)).map(word => {
    if (/^ребен(?:ок|к)/u.test(word)) return 'дет';
    if (/^(?:гулять|погулять|прогуляться|прогулк[аиуеой]*)$/u.test(word)) return 'прогул';
    if (/^[a-z]+$/.test(word)) return word.replaceAll('kh', 'h').replaceAll('yo', 'e');
    return word.match(wordPrefixes)?.[0] || word;
  }))];
}

export function prepareSearch(place, categoryLabel) {
  const names = words([place.name, ...(place.aliases || [])].join(' '));
  const locations = words(place.locality);
  const namesWithLatin = [...new Set([...names, ...names.map(transliterate)])];
  const spelling = [...new Set([...namesWithLatin, ...locations, ...locations.map(transliterate)])];
  const placeWords = words([place.area, place.region, place.address, place.visual, categoryLabel,
    place.lead, place.intro, place.see, ...(place.intents || [])].join(' '));
  const visitText = normalize([place.lead, place.intro, place.see, place.visit, ...(place.intents || [])].join(' '));
  if (/(?:^| )семейн\p{L}* (?:поездк|прогулк|отдых|посещ|маршрут|досуг)/u.test(visitText)) placeWords.push('дет');
  return {
    place,
    names: namesWithLatin,
    spelling,
    words: [...new Set([...spelling, ...placeWords])],
  };
}

export function matchesWord(word, term) {
  if (term === 'кафе') return word === term;
  return word.startsWith(term) && (term !== 'дет' || !word.startsWith('детал'));
}

const campingTerms = new Set(['палат', 'кемпинг']);
function matchesTerm(entry, term) {
  if (campingTerms.has(term)) return entry.place.lodgingType === 'camping';
  return entry.words.some(word => matchesWord(word, term));
}

function oneEditApart(word, term) {
  if (term.length < 5 || Math.abs(word.length - term.length) > 1) return false;
  // Find the first mismatch. Only the part after that position can need correction.
  let i = 0;
  while (i < word.length && word[i] === term[i]) i++;
  if (word.length > term.length) return word.slice(i + 1) === term.slice(i);
  if (word.length < term.length) return word.slice(i) === term.slice(i + 1);
  return word.slice(i + 1) === term.slice(i + 1) ||
    (word[i] === term[i + 1] && word[i + 1] === term[i] && word.slice(i + 2) === term.slice(i + 2));
}

export function searchPlaces(entries, terms) {
  const matches = entries.filter(entry => terms.every(term => matchesTerm(entry, term)));
  if (matches.length || !terms.length) return { matches, approximate: false };

  const suggestions = entries.filter(entry => {
    const missing = terms.filter(term => !matchesTerm(entry, term));
    return missing.length === 1 && !campingTerms.has(missing[0]) &&
      entry.spelling.some(word => oneEditApart(word, missing[0]));
  });
  return { matches: suggestions, approximate: suggestions.length > 0 };
}

export function nameRelevance(entry, terms) {
  return terms.filter(term => entry.names.some(word => matchesWord(word, term))).length;
}
