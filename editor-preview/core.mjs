// Publication-only patch builder; never includes private intake or photo originals.
export const categories={nature:'Природа',museums:'Музеи',history:'История',culture:'Культура',leisure:'Досуг',stay:'Ночлег'};
export const regions=['Воронежская область','Тамбовская область','Саратовская область','Волгоградская область'];
export const accesses={outdoor:'На открытом воздухе',schedule:'По расписанию',booking:'По записи',restricted:'Особый режим',verify:'Уточняется'};
export const fields={format:'Формат визита',exhibition:'Экспозиция',hours:'Режим работы',tickets:'Билеты',booking:'Запись',duration:'Продолжительность',accessibility:'Доступность',age:'Возраст',start:'Начало маршрута',distance:'Протяжённость',terrain:'Характер пути',season:'Сезон',permit:'Разрешение',restrictions:'Ограничения',equipment:'Снаряжение',period:'Датировка',heritage:'Охранный статус',interior:'Вход внутрь',services:'Богослужения',viewpoint:'Откуда смотреть',program:'Программа',audience:'Для кого',location:'Где искать',parking:'Парковка',swimming:'Статус купания',facilities:'Что есть на месте',rooms:'Размещение',checkin:'Заезд и выезд',pets:'С животными',food:'Питание',price:'Стоимость',arrival:'Подъезд',contacts:'Контакты',protectedArea:'Площадь памятника природы',interiorDetails:'Исторический интерьер'};
const key=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const trim=v=>typeof v==='string'?v.trim():'';
function require(ok,msg){if(!ok)throw new Error(msg)}
export function parseCatalog(raw){
  const prefix='export default ';
  const t=raw.trim();
  require(t.startsWith(prefix)&&t.endsWith(';'),'Неизвестный формат каталога');
  const obj=JSON.parse(t.slice(prefix.length,-1));
  require(Array.isArray(obj.places),'В каталоге отсутствуют места');
  return obj;
}
export function normalizeSearch(v){return trim(v).toLowerCase().replace(/ё/g,'е')}
export function findPlaces(places,query){
  const terms=normalizeSearch(query).split(/\s+/).filter(Boolean);
  return places.filter(p=>terms.every(t=>normalizeSearch([p.name,p.locality,p.area,p.address,p.id,...(p.aliases||[])].join(' ')).includes(t)));
}
export function buildPatch({base,places,visits,draft,sourceId}){
  require(/^[a-f0-9]{40}$/.test(base),'Не подтверждена версия каталога');
  require(key.test(sourceId),'Некорректный ID источника');
  require(!visits.sources?.[sourceId],'ID источника уже существует');
  const source={label:trim(draft.sourceLabel),url:trim(draft.sourceUrl),checked:trim(draft.checked)};
  let url;try{url=new URL(source.url)}catch{}
  require(source.label&&url?.protocol==='https:'&&url.hostname&&!url.username&&!url.password,'Укажите название и публичную HTTPS-ссылку на источник');
  require(/^\d{4}-\d{2}-\d{2}$/.test(source.checked)&&!Number.isNaN(Date.parse(source.checked))&&new Date(source.checked).toISOString().slice(0,10)===source.checked,'Проверьте дату источника');
  require(draft.confirmed===true,'Подтвердите проверку факта и отсутствие закрытых данных');
  require(Object.hasOwn(fields,draft.field),'Выберите поле');
  const text=trim(draft.fact);
  require(text,'Введите подтверждённый факт');
  const id=trim(draft.id);
  require(key.test(id),'ID места должен состоять из латинских букв, цифр и дефисов');
  const entry={id,facts:{[draft.field]:{text,source:sourceId}}};
  const patch={base,sources:{[sourceId]:source},create:[],update:[]};
  const existing=places.find(p=>p.id===id);
  if(draft.mode==='new'){
    require(!existing,'Такой ID уже существует');
    const p={id};
    for(const f of ['name','category','region','area','locality','address','intro','see','visit','access'])p[f]=trim(draft.place?.[f]);
    require(Object.keys(p).every(f=>f==='address'||p[f]),'Заполните обязательные поля нового места');
    require(Object.hasOwn(categories,p.category)&&regions.includes(p.region)&&Object.hasOwn(accesses,p.access),'Проверьте категорию, регион и доступ');
    require(!places.some(x=>normalizeSearch(x.name)===normalizeSearch(p.name)&&normalizeSearch(x.locality)===normalizeSearch(p.locality)),'Возможный дубль: такое название уже есть в этом населённом пункте');
    if(p.category==='stay'){
      require(['hotel','guesthouse','base'].includes(draft.place?.lodgingType),'Укажите тип ночлега');
      p.lodgingType=draft.place.lodgingType;
    }
    entry.place=p;patch.create.push(entry);
  }else{
    require(draft.mode==='edit'&&existing,'Выберите существующее место');
    const old=visits.places?.[id]?.facts?.[draft.field];
    if(old)entry.previous_facts={[draft.field]:old};
    patch.update.push(entry);
  }
  return patch;
}
