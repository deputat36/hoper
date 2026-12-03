// Editorial holds suspend suggestions while safe access is being verified.
export const recommendationHolds = new Map([
  ['novohopersk-krymskaya-gorka', {
    field:'facilities', source:'nav123-gorka-warning',
    // Pin the reviewed warning; edits require an explicit safety review.
    text:'В апреле 2024 года сообщалось об опасном состоянии парка. Безопасное открытие не подтверждено; не планируйте посещение до проверки.'
  }]
]);
export const safetyHoldWarning = 'Не планируйте посещение до подтверждения безопасности.';

export function validateRecommendationHolds(catalog, visits) {
  const places = new Map(catalog.places.map(place => [place.id, place]));
  for (const [id, {field, source, text}] of recommendationHolds) {
    const place = places.get(id);
    const fact = visits.places[id]?.facts?.[field];
    if (!place || place.nav !== false || !['verify', 'restricted'].includes(place.access) ||
        !fact?.text?.trim() || fact.source !== source || fact.text !== text || !visits.sources[source]) {
      throw new Error('Invalid recommendation hold evidence: ' + id);
    }
  }
  for (const route of catalog.routes) {
    if (route.stops.some(id => recommendationHolds.has(id))) {
      throw new Error('Published route contains a stop under a recommendation hold: ' + route.id);
    }
  }
}

// Source facts are advisory: they never certify that a place is open on a particular date.
export const conditionLabels=Object.freeze({
  hours:'Режим работы',season:'Сезон',booking:'Запись и бронирование',permit:'Разрешение',
  restrictions:'Ограничения',tickets:'Билеты',age:'Возраст',checkin:'Заезд и выезд',
  contacts:'Контакты',accessibility:'Доступность'
});
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'));
export function evidenceAge(checked,asOf){
  if(!validDate(checked)||!validDate(asOf))return 'unknown';
  const elapsed=(Date.parse(asOf+'T00:00:00Z')-Date.parse(checked+'T00:00:00Z'))/86400000;
  return elapsed<0?'unknown':elapsed>90?'review':'recorded';
}
export function visitReadiness(place,dataset,{asOf=new Date().toISOString().slice(0,10)}={}){
  const facts=(Object.hasOwn(dataset,place.id)&&Array.isArray(dataset[place.id])?dataset[place.id]:[])
    .filter(f=>(Object.hasOwn(conditionLabels,f.key)||f.safetyHold===true)&&typeof f.text==='string'&&f.text.trim())
    .map(f=>({...f,title:f.safetyHold===true?'Безопасность посещения':conditionLabels[f.key],age:evidenceAge(f.checked,asOf)}));
  const reasons=[];
  if(recommendationHolds.has(place.id))reasons.push(safetyHoldWarning);
  if(place.access==='restricted')reasons.push('Особый режим: заранее уточните разрешённый порядок посещения.');
  if(place.access==='booking')reasons.push('Уточните запись или бронирование на выбранную дату.');
  if(place.access==='verify')reasons.push('Доступ необходимо подтвердить до поездки.');
  if(place.access==='schedule')reasons.push('Сверьте расписание на дату посещения.');
  if(place.category==='stay')reasons.push('Подтвердите наличие мест, условия заезда и выезда.');
  if(facts.some(f=>f.key==='permit'))reasons.push('Проверьте правила получения разрешения.');
  if(facts.some(f=>f.key==='season'))reasons.push('Проверьте сезонные условия.');
  if(facts.some(f=>f.key==='restrictions'||f.key==='age'))reasons.push('Уточните ограничения для участников поездки.');
  if(facts.some(f=>f.age!=='recorded'))reasons.push('Часть сведений требует повторной проверки.');
  const hasHours=facts.some(f=>f.key==='hours');
  if(!hasHours&&place.access!=='outdoor')reasons.push('Режим работы в редакционной базе не указан.');
  return {id:place.id,hasHours,facts,reasons:[...new Set(reasons)],hasEvidence:facts.length>0,attention:reasons.length>0};
}
