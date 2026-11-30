import {parseVkVideoSource,validateVideoCatalog} from './vk-videos.js';

const headersAllowed=new Set(['id','title','source','place_ids','route_ids','description','contributor_id','order','published']);
const keyOf=source=>{const p=parseVkVideoSource(source);return p.oid+'_'+p.id;};
const splitIds=value=>value.split(';').map(s=>s.trim()).filter(Boolean);

// Supports CSV exported by Excel (comma or semicolon, BOM, quoted multiline cells).
export function parseVideoCsv(input){
  if(typeof input!=='string'||input.length>5000000)throw Error('CSV: файл слишком большой или некорректный.');
  const text=input.replace(/^\uFEFF/,'');
  const first=text.split(/\r?\n/,1)[0];
  const delimiter=first.includes(';')&&!first.includes(',')?';':',';
  const rows=[];let row=[],field='',quoted=false,closed=false;
  const finishField=()=>{row.push(field);field='';closed=false;};
  const finishRow=()=>{finishField();if(row.some(s=>s.trim()))rows.push(row);row=[];};
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){
      if(ch==='"'&&text[i+1]==='"'){field+='"';i++;}
      else if(ch==='"'){quoted=false;closed=true;}
      else field+=ch;
    }else if(ch===delimiter)finishField();
    else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&text[i+1]==='\n')i++;finishRow();}
    else if(ch==='"'&&!field&&!closed)quoted=true;
    else if(ch==='"'||closed)throw Error('CSV: некорректная кавычка в записи '+(rows.length+1)+'.');
    else field+=ch;
  }
  if(quoted)throw Error('CSV: не закрыта кавычка.');
  if(field.length||row.length||closed)finishRow();
  if(!rows.length)throw Error('CSV пуст.');
  const headers=rows.shift().map(s=>s.trim());
  if(new Set(headers).size!==headers.length||headers.some(h=>!headersAllowed.has(h)))throw Error('CSV: неизвестные или повторяющиеся столбцы.');
  if(!headers.includes('title')||!headers.includes('source'))throw Error('CSV: необходимы столбцы title и source.');
  if(rows.length>5000)throw Error('CSV: не более 5000 записей за один импорт.');
  return rows.map((values,index)=>{
    if(values.length!==headers.length)throw Error('CSV: неверное число полей в записи '+(index+2)+'.');
    return Object.fromEntries([...headersAllowed].map(h=>[h,(values[headers.indexOf(h)]??'').trim()]));
  });
}

// No modification of the supplied catalog. Existing videos are never overwritten.
export function planVideoImport(text,current,catalog,{allowPublish=false}={}){
  validateVideoCatalog(current,catalog.places,catalog.routes);
  const rows=parseVideoCsv(text);
  const byId=new Map(current.videos.map(v=>[v.id,v]));
  const byKey=new Map(current.videos.map(v=>[keyOf(v.source),v]));
  const added=[],skipped=[],seenIds=new Set(),seenKeys=new Set();
  for(const [index,row] of rows.entries()){
    try{
      if(!row.title||!row.source)throw Error('обязательны title и source.');
      const parsed=parseVkVideoSource(row.source),key=keyOf(row.source);
      const generatedId='vk-'+(parsed.oid.startsWith('-')?'group-'+parsed.oid.slice(1):'user-'+parsed.oid)+'-'+parsed.id;
      const existing=byKey.get(key);
      const id=row.id||existing?.id||generatedId;
      if(seenIds.has(id)||seenKeys.has(key))throw Error('повтор видео или ID внутри пакета.');
      seenIds.add(id);seenKeys.add(key);
      if(byId.has(id)&&keyOf(byId.get(id).source)!==key)throw Error('ID уже принадлежит другому видео.');
      if(existing){
        if(row.id&&row.id!==existing.id)throw Error('видео уже имеет другой ID: '+existing.id+'.');
        skipped.push({id:existing.id,title:existing.title,reason:'Уже в каталоге; запись сохранена без изменений.'});
        continue;
      }
      const flag=row.published.toLowerCase();
      if(flag&&!['true','false'].includes(flag))throw Error('published: допустимы только true и false.');
      if(flag==='true'&&!allowPublish)throw Error('публикация требует отдельного разрешения --allow-publish.');
      const contributorId=row.contributor_id||'alisher-sharipov';
      const order=row.order?Number(row.order):(current.videos.length+index+1)*10;
      const video={id,title:row.title,description:row.description,source:row.source,contributorId,
        placeIds:splitIds(row.place_ids),routeIds:splitIds(row.route_ids),order,published:flag==='true'};
      added.push(video);
    }catch(error){throw Error('Запись '+(index+2)+': '+error.message);}
  }
  const next={...current,videos:[...current.videos,...added]};
  const report=validateVideoCatalog(next,catalog.places,catalog.routes);
  return {next,added,skipped,report};
}
