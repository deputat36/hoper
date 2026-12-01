const videoHosts=new Set(['vk.com','www.vk.com','m.vk.com','vkvideo.ru','www.vkvideo.ru','vk.ru','www.vk.ru']);
const idPattern=/^[a-z0-9][a-z0-9-]{1,63}$/;
const numericOwner=/^-?\d+$/;
const numericVideo=/^\d+$/;
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const safeContributorUrl=value=>{try{const url=new URL(value);return url.protocol==='https:'&&videoHosts.has(url.hostname.toLowerCase())&&!url.username&&!url.password?url.href:'';}catch{return '';}};

export function parseVkVideoSource(input){
  if(typeof input!=='string'||!input.trim())throw new Error('Укажите ссылку или код встраивания видео ВКонтакте.');
  const rawInput=input.trim();
  const iframe=rawInput.match(/<iframe\b[^>]*?\bsrc\s*=\s*(["'])(.*?)\1/i);
  let raw=(iframe?iframe[2]:rawInput).replaceAll('&amp;','&').replaceAll('&#38;','&').trim();
  if(raw.startsWith('//'))raw='https:'+raw;
  let url;
  try{url=new URL(raw);}catch{throw new Error('Не удалось распознать ссылку на видео ВКонтакте.');}
  if(url.protocol!=='https:'||!videoHosts.has(url.hostname.toLowerCase())||url.username||url.password)
    throw new Error('Разрешены только ссылки с официальных доменов VK: vk.com, vkvideo.ru или vk.ru.');
  let oid=url.searchParams.get('oid'),id=url.searchParams.get('id');
  if(url.pathname==='/video_ext.php'){
    // The official export code contains oid/id and usually a per-video hash.
  }else{
    const direct=url.pathname.match(/^\/video(-?\d+)_(\d+)\/?$/);
    const shared=(url.searchParams.get('z')||'').match(/(?:^|\/)video(-?\d+)_(\d+)/);
    const match=direct||shared;
    if(!match)throw new Error('Нужна ссылка на обычное видео VK или код «Экспортировать». Ссылки на клипы пока не поддерживаются.');
    oid=match[1];id=match[2];
  }
  if(!oid||!numericOwner.test(oid)||Number(oid)===0||!id||!numericVideo.test(id)||Number(id)===0)
    throw new Error('В ссылке отсутствуют корректные идентификаторы владельца или видео.');
  const hash=url.searchParams.get('hash')||'';
  if(hash&&!/^[a-zA-Z0-9_-]{1,128}$/.test(hash))throw new Error('В ссылке обнаружен некорректный ключ видео.');
  const rawHd=url.searchParams.get('hd')||'2',hd=/^[1-4]$/.test(rawHd)?rawHd:'2';
  const host=url.hostname.toLowerCase().replace(/^www\./,'');
  const embed=new URL('/video_ext.php','https://'+host);
  embed.searchParams.set('oid',oid);embed.searchParams.set('id',id);
  if(hash)embed.searchParams.set('hash',hash);
  embed.searchParams.set('hd',hd);
  const watch=new URL('/video'+oid+'_'+id,'https://'+host);
  return {oid,id,hash,hd,host,embedUrl:embed.href,watchUrl:watch.href,hasHash:Boolean(hash)};
}

export function validateVideoCatalog(data,places,routes){
  if(!data||typeof data!=='object'||!data.contributors||typeof data.contributors!=='object'||!Array.isArray(data.videos))
    throw new Error('Каталог видео должен содержать contributors и videos.');
  const placeIds=new Set(places.map(p=>p.id)),routeIds=new Set(routes.map(r=>r.id)),videoIds=new Set(),embedIds=new Set();
  for(const [id,author] of Object.entries(data.contributors)){
    if(!idPattern.test(id)||!author||typeof author.name!=='string'||!author.name.trim())throw new Error('Некорректный автор: '+id);
    if(author.publicProfile!==undefined&&typeof author.publicProfile!=='boolean')throw new Error(id+': publicProfile должен быть логическим.');
    if(author.publicProfile===true&&(!author.projectName||typeof author.projectName!=='string'||!author.projectDescription||typeof author.projectDescription!=='string'))throw new Error(id+': заполните название и описание проекта.');
  }
  const playlistIds=new Set(),playlistKeys=new Set();
  if(data.playlists!==undefined&&!Array.isArray(data.playlists))throw new Error('playlists должен быть массивом.');
  for(const playlist of data.playlists||[]){
    if(!playlist||!idPattern.test(playlist.id||'')||playlistIds.has(playlist.id))throw new Error('Пустой или повторяющийся ID плейлиста.');
    playlistIds.add(playlist.id);
    if(!Object.hasOwn(data.contributors,playlist.contributorId))throw new Error(playlist.id+': неизвестный автор плейлиста.');
    const safeUrl=safeContributorUrl(playlist.url);
    const match=safeUrl&&new URL(safeUrl).pathname.match(/^\/video\/playlist\/(-?[1-9]\d*)_([1-9]\d*)\/?$/);
    if(!match)throw new Error(playlist.id+': нужна официальная ссылка на плейлист VK.');
    const key=match[1]+'_'+match[2];
    if(playlistKeys.has(key))throw new Error(playlist.id+': плейлист уже существует.');
    playlistKeys.add(key);
    if(!['pending-review','reviewed','unavailable'].includes(playlist.accessStatus))throw new Error(playlist.id+': неверный статус проверки плейлиста.');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(playlist.receivedAt||'')||!Number.isFinite(Date.parse(playlist.receivedAt))||new Date(playlist.receivedAt).toISOString().slice(0,10)!==playlist.receivedAt)throw new Error(playlist.id+': неверная дата получения.');
  }
  for(const video of data.videos){
    if(!video||!idPattern.test(video.id||'')||videoIds.has(video.id))throw new Error('Пустой или повторяющийся ID видео.');
    videoIds.add(video.id);
    if(typeof video.title!=='string'||!video.title.trim()||video.title.length>160)throw new Error(video.id+': укажите название до 160 символов.');
    if(video.description!==undefined&&(typeof video.description!=='string'||video.description.length>800))throw new Error(video.id+': описание должно быть строкой до 800 символов.');
    if(video.durationSeconds!==undefined&&(!Number.isSafeInteger(video.durationSeconds)||video.durationSeconds<1))
      throw new Error(video.id+': durationSeconds должен быть положительным целым числом.');
    if(video.externalOnly!==undefined&&typeof video.externalOnly!=='boolean')
      throw new Error(video.id+': externalOnly должен быть логическим.');
    if(video.playlistIds!==undefined&&(!Array.isArray(video.playlistIds)||new Set(video.playlistIds).size!==video.playlistIds.length||video.playlistIds.some(id=>!playlistIds.has(id))))
      throw new Error(video.id+': укажите известные плейлисты без повторов.');
    if(typeof video.published!=='boolean')throw new Error(video.id+': published должен быть true или false.');
    if(!Number.isInteger(video.order)||video.order<0)throw new Error(video.id+': order должен быть целым неотрицательным числом.');
    if(!Object.hasOwn(data.contributors,video.contributorId)||!data.contributors[video.contributorId]?.name)throw new Error(video.id+': не найден автор видео.');
    const profileUrl=data.contributors[video.contributorId].profileUrl;
    if(profileUrl!==undefined&&profileUrl!==null&&!safeContributorUrl(profileUrl))throw new Error(video.id+': ссылка на профиль автора должна вести на официальный домен VK.');
    if(!Array.isArray(video.placeIds)||!Array.isArray(video.routeIds))
      throw new Error(video.id+': placeIds и routeIds должны быть массивами.');
    if(video.published&&!video.placeIds.length&&!video.routeIds.length)
      throw new Error(video.id+': привяжите видео хотя бы к одному месту или маршруту.');
    for(const [kind,ids,valid] of [['место',video.placeIds,placeIds],['маршрут',video.routeIds,routeIds]]){
      if(new Set(ids).size!==ids.length)throw new Error(video.id+': повторяется привязка к '+kind+'.');
      for(const id of ids)if(!valid.has(id))throw new Error(video.id+': неизвестный ID '+kind+' '+id+'.');
    }
    const parsed=parseVkVideoSource(video.source||'');
    const unique=parsed.oid+'_'+parsed.id;
    if(embedIds.has(unique))throw new Error(video.id+': это видео уже присутствует в каталоге.');
    embedIds.add(unique);
  }
  return {videos:data.videos.length,published:data.videos.filter(v=>v.published).length,places:placeIds.size,routes:routeIds.size};
}

// Count only explicit place links from published videos, once per video/place.
export function publishedPlaceVideoCounts(data){
  const counts=new Map();
  for(const video of data.videos){
    if(video.published!==true)continue;
    for(const id of new Set(video.placeIds||[]))counts.set(id,(counts.get(id)||0)+1);
  }
  return counts;
}

export function videosFor(kind,id,data){
  if(!['place','route','author'].includes(kind))return [];
  const key=kind==='place'?'placeIds':'routeIds';
  return data.videos.filter(v=>v.published===true&&(kind==='author'?v.contributorId===id:v[key]?.includes(id)))
    .sort((a,b)=>a.order-b.order||a.title.localeCompare(b.title,'ru'));
}

export function renderVideoCard(video,data){
    const parsed=parseVkVideoSource(video.source);
    const contributor=data.contributors[video.contributorId];
    const description=video.description?'<p class="vk-video-description">'+escapeHtml(video.description)+'</p>':'';
    const profileUrl=safeContributorUrl(contributor.profileUrl);
    const internal=contributor.publicProfile===true&&idPattern.test(video.contributorId);
    const credit=internal?'<a href="/avtory/'+escapeHtml(video.contributorId)+'/">'+escapeHtml(contributor.name)+'</a>':profileUrl?'<a href="'+escapeHtml(profileUrl)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(contributor.name)+'</a>':escapeHtml(contributor.name);
    const duration=video.durationSeconds;
    const minutes=Math.floor((duration||0)/60);
    const seconds=String((duration||0)%60).padStart(2,'0');
    const durationText=minutes<60?minutes+':'+seconds:Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0')+':'+seconds;
    const durationBadge=duration?'<span class="vk-video-duration" aria-label="Длительность '+durationText+'">'+durationText+'</span>':'';
    const stage=video.externalOnly?'':'<div class="vk-video-stage"><button class="vk-video-load" type="button" data-vk-video-play data-vk-embed="'+escapeHtml(parsed.embedUrl)+'" data-vk-title="'+escapeHtml(video.title)+'" aria-label="Загрузить видео: '+escapeHtml(video.title)+'">'+
      '<span class="vk-video-play-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10-6.5z"/></svg></span><span>Загрузить видеоплеер</span></button></div>';
    return '<article class="vk-video-card'+(video.externalOnly?' vk-video-card-link':'')+'" data-vk-video-card="'+escapeHtml(video.id)+'">'+stage+
      '<div class="vk-video-copy"><div class="vk-video-heading"><h3>'+escapeHtml(video.title)+'</h3>'+durationBadge+'</div>'+description+
      '<p class="vk-video-credit">Видео: '+credit+'</p>'+
      '<a class="vk-video-external" href="'+escapeHtml(parsed.watchUrl)+'" target="_blank" rel="noopener noreferrer" aria-label="Смотреть в VK Видео: '+escapeHtml(video.title)+' (новая вкладка)">Смотреть в VK Видео ↗</a></div></article>';
}

export function renderVideoSection(kind,id,data){
  const videos=videosFor(kind,id,data);
  if(!videos.length)return '';
  const heading=kind==='author'?'Видео автора':kind==='route'?'Видео по маршруту':'Видео о месте';
  const cards=videos.map(video=>renderVideoCard(video,data)).join('');
  return '<section class="guide-section vk-video-section" id="videos-h" aria-labelledby="vk-videos-title">'+
    '<div class="section-heading"><div><h2 id="vk-videos-title">'+heading+'</h2></div><span class="vk-video-count">'+videos.length+' видео'+'</span></div>'+
    '<div class="vk-video-grid">'+cards+'</div></section>';
}

const installedRoots=new WeakSet();
export function installVkVideoPlayers(root){
  if(!root||installedRoots.has(root))return;
  installedRoots.add(root);
  root.addEventListener('click',event=>{
    const button=event.target?.closest?.('[data-vk-video-play]');
    if(!button||!root.contains(button))return;
    event.preventDefault();
    try{
      const parsed=parseVkVideoSource(button.dataset.vkEmbed||'');
      const iframe=document.createElement('iframe');
      iframe.src=parsed.embedUrl;
      iframe.title=button.dataset.vkTitle||'Видео ВКонтакте';
      iframe.loading='eager';
      iframe.referrerPolicy='strict-origin-when-cross-origin';
      iframe.allow='encrypted-media; fullscreen; picture-in-picture; screen-wake-lock';
      iframe.allowFullscreen=true;
      iframe.setAttribute('allowfullscreen','');
      iframe.setAttribute('frameborder','0');
      const stage=button.closest('.vk-video-stage')||button.parentElement;
      stage.replaceChildren(iframe);
      stage.classList.add('is-playing');
      const card=button.closest('[data-vk-video-card]');
      if(card)card.dataset.loaded='true';
    }catch{
      button.disabled=true;
      button.textContent='Ссылка на видео не прошла проверку';
    }
  });
}
