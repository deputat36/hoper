function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

function photoRights(c){
 if(c.rightsMode==="author_permission"){
  const source=c.source?'<a href="'+esc(c.source)+'" target="_blank" rel="noopener noreferrer">Источник</a> · ':'';
  return source+'С разрешения автора · Размер изменён';
 }
 return '<a href="'+esc(c.source)+'" target="_blank" rel="noopener noreferrer">Оригинал</a> · <a href="'+esc(c.licenseUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(c.license)+'</a> · Размер изменён';
}

export function renderMediaLibrary(page,media){
 const regions=[...new Set(media.photos.flatMap(m=>m.places.map(p=>p.region)))].sort((a,b)=>a.localeCompare(b,"ru"));
 const linked=m=>[...m.places,...m.routes].map(p=>'<a href="'+esc(p.path)+'">'+esc(p.name)+'</a>').join(" · ");
 const photos=media.photos.map(m=>{const c=m.cover;return '<article class="media-tile" id="'+esc(m.id)+'" data-media-kind="photo" data-media-regions="'+esc(JSON.stringify([...new Set(m.places.map(p=>p.region))]))+'" data-media-search="'+esc([c.title,c.caption,c.author,c.year,c.license,...m.places.flatMap(p=>[p.name,p.locality,p.region])].join(" "))+'"><figure><a href="'+esc(c.src)+'" aria-label="Открыть фотографию: '+esc(c.caption)+'"><img src="'+esc(c.thumb)+'" width="'+c.thumbWidth+'" height="'+Math.round(c.height*c.thumbWidth/c.width)+'" alt="'+esc(c.alt)+'" loading="lazy" decoding="async"></a><figcaption><h3>'+esc(c.caption)+'</h3><p>'+esc(c.author)+' · '+esc(c.year)+'</p><p>'+photoRights(c)+'</p><p>'+linked(m)+'</p></figcaption></figure></article>';}).join("");
 const videos=media.videos.map(m=>'<article class="media-tile" id="'+esc(m.id)+'" data-media-kind="video" data-media-regions="'+esc(JSON.stringify([...new Set(m.places.map(p=>p.region))]))+'" data-media-search="'+esc([m.title,m.author.name,...[...m.places,...m.routes].map(p=>p.name)].join(" "))+'"><h3>'+esc(m.title)+'</h3><p>Видео: '+esc(m.author.name)+'</p><p>'+esc(m.video.description??"")+'</p><p>'+linked(m)+'</p><p><a href="'+esc(m.source)+'" target="_blank" rel="noopener noreferrer">Смотреть на ВКонтакте</a></p><p>Внешняя публикация, лицензия на скачивание не указана.</p></article>').join("");
 const block='<p class="media-count">Фотографий: '+media.photos.length+' · Опубликованных видео: '+media.videos.length+'</p><form id="media-filters" class="portal-search-form" hidden><label>Поиск по материалам<input type="search" id="media-query" placeholder="Место, автор, год"></label><label>Область<select id="media-region"><option value="">Все области</option>'+regions.map(r=>'<option value="'+esc(r)+'">'+esc(r)+'</option>').join("")+'</select></label><label>Тип<select id="media-kind"><option value="">Все материалы</option><option value="photo">Фотографии</option><option value="video">Видео</option></select></label><button class="button outline" type="reset">Сбросить</button></form><p id="media-status" role="status" hidden></p><section class="guide-section" aria-labelledby="media-photo-h"><h2 id="media-photo-h">Фотографии</h2><div class="media-grid">'+photos+'</div></section><section class="guide-section" aria-labelledby="media-video-h"><h2 id="media-video-h">Видео</h2>'+(videos?'<div class="media-grid">'+videos+'</div>':'<p>Проверенные отдельные ролики пока не опубликованы.</p>')+'<p><a href="/video/">Видеотека и авторские материалы</a></p></section>';
 const marker=/<!-- media-library:start -->[\s\S]*?<!-- media-library:end -->/;
 if(!marker.test(page))throw Error("Missing media marker");
 return page.replace(marker,()=> "<!-- media-library:start -->\n"+block+"\n<!-- media-library:end -->");
}

export function patchMediaLink(page,placeId,media){
 const marker=/<!-- media-credit-link:start -->[\s\S]*?<!-- media-credit-link:end -->/;
 const photo=media.photos.find(m=>m.coverPlaces.includes(placeId));
 page=page.replace(marker,"");
 if(!photo)return page;
 const anchor=/<figure class="guide-figure guide-photo" id="place-photo">[\s\S]*?<\/figure>/;
 if(!anchor.test(page))throw Error("Missing cover figure "+placeId);
 return page.replace(anchor,s=>s+'<!-- media-credit-link:start --><p class="media-card-link"><a href="'+esc(photo.path)+'">Снимок в медиатеке</a></p><!-- media-credit-link:end -->');
}

export function patchPhotoGallery(page,placeId,media){
 const marker=/<!-- place-gallery:start -->[\s\S]*?<!-- place-gallery:end -->/;
 const photos=media.photos.filter(m=>m.places.some(p=>p.id===placeId)&&!m.coverPlaces.includes(placeId));
 if(!photos.length)return page.replace(marker,"");
 const items=photos.map(m=>{const c=m.cover;return '<figure class="media-tile"><a href="'+esc(c.src)+'" aria-label="Открыть фотографию: '+esc(c.caption)+'"><img src="'+esc(c.thumb)+'" width="'+c.thumbWidth+'" height="'+Math.max(1,Math.round(c.height*c.thumbWidth/c.width))+'" alt="'+esc(c.alt)+'" loading="lazy" decoding="async"></a><figcaption><h3>'+esc(c.caption)+'</h3><p>'+esc(c.author)+' · '+esc(c.year)+'</p><p>'+photoRights(c)+'</p><p><a href="'+esc(m.path)+'">В медиатеке</a></p></figcaption></figure>';}).join("");
 const html='<!-- place-gallery:start --><section class="guide-section" aria-labelledby="place-photo-gallery-h"><h2 id="place-photo-gallery-h">Фотогалерея</h2><div class="media-grid">'+items+'</div></section><!-- place-gallery:end -->';
 if(marker.test(page))return page.replace(marker,()=>html);
 const anchor=/<section class="guide-section" aria-labelledby="sources-h">/;
 if(!anchor.test(page))throw Error("Missing gallery anchor "+placeId);
 return page.replace(anchor,s=>html+'\n'+s);
}
