import {editableFields} from './editor-core.js';

const sizes = new Set([5,10,20]);
const clean = x => typeof x==='string'?x.trim():'';

// Stable fingerprint of the selected IDs and fields. A new answer is still a draft.
function fingerprint(items){
  let hash=2166136261;
  for(const ch of JSON.stringify(items.map(p=>[p.catalog_id,p.questions.map(q=>q.field)]))){
    hash=Math.imul(hash^ch.charCodeAt(0),16777619);
  }
  return (hash>>>0).toString(16).padStart(8,'0');
}

export function researchBatches(questions,catalog,visits,{size=10,focusOnly=true}={}){
  if(!sizes.has(size))throw Error('Размер партии: 5, 10 или 20 мест.');
  const places=new Map(catalog.places.map(p=>[p.id,p]));
  const grouped=new Map();
  for(const q of questions){
    if(focusOnly&&!q.focus)continue;
    const p=places.get(q.place_id);
    if(!p||!editableFields(p).some(f=>f.key===q.field)||!clean(q.question)||
       Object.hasOwn(visits.places[p.id]?.facts??{},q.field))continue;
    if(!grouped.has(p.id)){
      const refs=new Set(Object.values(visits.places[p.id]?.facts??{}).map(f=>f.source));
      const knownSources=[...refs].map(id=>visits.sources[id]).filter(s=>s&&/^https:\/\//.test(s.url)).map(s=>({label:s.label,url:s.url,checked:s.checked}));
      grouped.set(p.id,{entity_id:p.id,catalog_id:p.id,name:p.name,region:p.region,area:p.area,locality:p.locality,
        category:p.category,official_url:/^https:\/\//.test(p.official??'')?p.official:null,
        known_sources:knownSources,questions:[]});
    }
    const item=grouped.get(p.id);
    if(!item.questions.some(x=>x.field===q.field))item.questions.push({field:q.field,question:q.question});
  }
  const all=[...grouped.values()];
  const batches=[];
  for(let i=0;i<all.length;i+=size){
    const items=all.slice(i,i+size);
    batches.push({kind:'internal_research_assignment',schemaVersion:1,publication_allowed:false,
      package_id:'editor-'+fingerprint(items),number:batches.length+1,
      items,question_count:items.reduce((s,p)=>s+p.questions.length,0)});
  }
  return batches;
}

export function researchPrompt(batch){
  if(!batch?.items?.length||batch.publication_allowed!==false)throw Error('Нет заданий для исследования.');
  const instructions=[
    'Ты исследователь туристического портала «Прихопёрье». Проверь только перечисленные места и вопросы.',
    'Не доверяй совпадению названия: проверяй регион, район, населённый пункт и идентичность объекта. Существующие ссылки — отправная точка, не доказательство актуальности.',
    'Приоритет: официальные страницы организации, администрации, учреждения, дирекции ООПТ; затем достоверные локальные публикации. Используй публичные источники, которые действительно смог открыть. Не выдумывай ссылки, даты, телефоны, цены, часы работы, координаты, отзывы.',
    'Не выдавай старую публикацию об открытии за текущее состояние. Для сезонных и меняющихся данных укажи дату или период, а для противоречий опиши обе версии в unresolved. Не добавляй факт, если источник недоступен или не подтверждает его.',
    'Верни один валидный JSON без комментариев. Используй только перечисленные entity_id и field. Каждый факт — короткий самостоятельный текст на русском языке, value строго строка; приведи source_ids на реально открытые источники. Неподтверждённое оставь в unresolved, не записывай как факт.',
    'В sources укажи уникальные ID латиницей и дефисами, название, прямой HTTPS URL, фактическую дату просмотра checked (YYYY-MM-DD), дату публикации если известна и короткое основание. Не меняй дату проверки старого источника без его повторного открытия.',
    'Никакой автоматической публикации: весь результат является исследовательским черновиком. Не добавляй другие места, даже если нашёл интересные объекты.',
    'Структура результата (значения в примере условны, не копировать в результат):',
    JSON.stringify({metadata:{package_id:batch.package_id,publication_allowed:false},places:[{entity_id:'ID из задания',catalog_id:'тот же ID',name:'Название',region:'Регион',area:'Район',locality:'Населённый пункт'}],facts:[{entity_id:'ID из задания',field:'поле из задания',value:'Подтверждённое сведение',source_ids:['source-1'],verification_status:'candidate'}],sources:[{source_id:'source-1',label:'Название источника',url:'https://example.org/page',checked:'YYYY-MM-DD',published:null,evidence:'Краткое основание'}],unresolved:[{entity_id:'ID из задания',field:'поле',reason:'Почему не удалось подтвердить'}]},null,2),
    'ЗАДАНИЕ:',
    JSON.stringify(batch,null,2),
  ];
  return instructions.join('\n\n');
}
