const licenses={"CC BY 4.0":"https://creativecommons.org/licenses/by/4.0","CC BY-SA 4.0":"https://creativecommons.org/licenses/by-sa/4.0","CC BY-SA 3.0":"https://creativecommons.org/licenses/by-sa/3.0","CC BY 3.0":"https://creativecommons.org/licenses/by/3.0","Общественное достояние":"https://creativecommons.org/publicdomain/mark/1.0","CC0 1.0":"https://creativecommons.org/publicdomain/zero/1.0"};

export function mediaRows(catalog,videoData,parseVideo){
 const fail=m=>{throw Error("Media: "+m);},assets=new Map(),files=new Map(),sources=new Map(),ids=new Set();
 const str=v=>typeof v==="string"&&!!v.trim();
 const web=v=>str(v)&&/^https:\/\/[^/\s@]+\/[^\s<>\\]*$/i.test(v);
 const path=v=>str(v)&&/^\/media\/photos\/[a-z0-9-]+\.webp$/.test(v);
 const stable=c=>JSON.stringify([c.asset,c.title,c.author,c.year,c.license,c.licenseUrl.replace(/\/$/,""),c.source,c.src,c.thumb,c.width,c.height,c.thumbWidth]);
 for(const p of catalog.places){
  const c=p.cover;if(!c)continue;
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.asset)||!["title","author","caption","alt"].every(k=>str(c[k]))||!(Number.isInteger(c.year)&&c.year>0||str(c.year))||!Object.hasOwn(licenses,c.license)||!str(c.licenseUrl)||c.licenseUrl.replace(/\/$/,"")!==licenses[c.license]||!web(c.source)||!path(c.src)||!path(c.thumb)||c.src===c.thumb||![c.width,c.height,c.thumbWidth].every(x=>Number.isInteger(x)&&x>0)||c.thumbWidth>c.width)fail("incomplete rights or file metadata "+p.id);
  if(assets.has(c.asset)){
   const existing=assets.get(c.asset);
   if(stable(existing.cover)!==stable(c))fail("conflicting asset "+c.asset);
   existing.places.push(p);continue;
  }
  for(const f of [c.src,c.thumb]){if(files.has(f))fail("reused file with different asset "+f);files.set(f,c.asset);}
  if(sources.has(c.source))fail("reused original with different asset "+c.asset);
  sources.set(c.source,c.asset);
  const id="media-photo-"+c.asset;ids.add(id);
  assets.set(c.asset,{id,kind:"photo",title:c.title,cover:c,places:[p],routes:[],rights:{mode:"licensed_copy",license:c.license,licenseUrl:c.licenseUrl},path:"/media-library/#"+id});
 }
 const photos=[...assets.values()].sort((a,b)=>a.id.localeCompare(b.id,"en"));
 const placeMap=new Map(catalog.places.map(p=>[p.id,p])),routeMap=new Map(catalog.routes.map(r=>[r.id,r]));
 const videos=[];
 for(const v of videoData.videos){
  if(v.published!==true)continue;
  const author=videoData.contributors[v.contributorId],parsed=parseVideo(v.source),id="media-video-"+v.id;
  if(ids.has(id)||!author?.name)fail("invalid video "+v.id);
  ids.add(id);
  const places=v.placeIds.map(id=>placeMap.get(id)),routes=v.routeIds.map(id=>routeMap.get(id));
  if([...places,...routes].some(x=>!x)||!places.length&&!routes.length)fail("missing video relation "+v.id);
  videos.push({id,kind:"video",title:v.title,video:v,author,places,routes,rights:{mode:v.externalOnly?"external_link":"external_embed",license:null,licenseUrl:null},source:parsed.watchUrl,path:"/media-library/#"+id});
 }
 return {photos,videos:videos.sort((a,b)=>a.id.localeCompare(b.id,"en"))};
}

export function photoSearchRows(media){
 return media.photos.map(m=>({id:m.id,kind:"photo",name:m.cover.caption,path:m.path,context:[m.cover.author,String(m.cover.year),...new Set(m.places.map(p=>p.locality))].join(" · "),summary:m.cover.alt,keywords:["фото фотография снимок",m.title,m.cover.license,...m.places.flatMap(p=>[p.name,p.locality,p.region])].join(" ")}));
}
