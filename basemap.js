export const earthRadiusKm = 6371.0088;
const rad = Math.PI / 180;
// Trusted provider configuration. No visitor-supplied URLs or offline prefetch.
export const osmProvider=Object.freeze({id:'osm-standard',tileBase:'https://tile.openstreetmap.org/',minZoom:4,maxZoom:16});

export function worldPosition({ lat, lon }) {
  const phi = Math.max(-85.05112878, Math.min(85.05112878, lat)) * rad;
  return { x: (lon + 180) / 360, y: (1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2 };
}

export function rangeRing(center, distanceKm) {
  const lat = center.lat * rad;
  const lon = center.lon * rad;
  const distance = distanceKm / earthRadiusKm;
  return Array.from({ length: 96 }, (_, index) => {
    const heading = index / 96 * 2 * Math.PI;
    const edgeLat = Math.asin(Math.sin(lat) * Math.cos(distance) + Math.cos(lat) * Math.sin(distance) * Math.cos(heading));
    const edgeLon = lon + Math.atan2(
      Math.sin(heading) * Math.sin(distance) * Math.cos(lat),
      Math.cos(distance) - Math.sin(lat) * Math.sin(edgeLat)
    );
    return { lat: edgeLat / rad, lon: edgeLon / rad };
  });
}

export function createProviderTileLayer(pane, onChange, options={}) {
  const { yandexKey='', doc=globalThis.document, raf=globalThis.requestAnimationFrame, schedule=globalThis.setTimeout, cancel=globalThis.clearTimeout, clock=()=>Date.now() }=options;
  const keyValid=typeof yandexKey==='string'&&yandexKey.length>0&&yandexKey.length<=256&&!/[\s\x00-\x1f\x7f]/.test(yandexKey);
  let provider='osm-standard', consent=false, status='idle', frameKey=null, notify=null, timer=null, lastYandexStart=-Infinity;
  const tiles=new Map();
  function setStatus(next){
    if(status===next)return;
    status=next;
    if(notify===null)notify=raf(()=>{notify=null;onChange();});
  }
  function updateStatus(){
    const s=[...tiles.values()].map(t=>t.state), loaded=s.filter(x=>x==='loaded').length;
    setStatus(provider==='scheme'||pane.hidden?'idle':loaded===s.length&&loaded?'online':loaded?'partial':s.some(x=>x==='loading'||x==='queued')?'loading':'unavailable');
  }
  function remove(k,t){
    tiles.delete(k);
    t.img.removeEventListener('load',t.load);
    t.img.removeEventListener('error',t.error);
    t.img.removeAttribute('src');t.img.remove();
  }
  function clear(){
    if(timer!==null){cancel(timer);timer=null;}
    for(const [k,t] of tiles)remove(k,t);
    frameKey=null;pane.hidden=true;setStatus('idle');
  }
  function select(next, allowYandex=false){
    if(!['osm-standard','yandex-tiles','scheme'].includes(next))return false;
    if(next==='yandex-tiles'&&(!keyValid||allowYandex!==true))return false;
    if(provider===next&&consent===(next==='yandex-tiles'))return true;
    clear();provider=next;consent=next==='yandex-tiles';return true;
  }
  function url(k){
    if(provider==='osm-standard')return 'https://tile.openstreetmap.org/'+k+'.png';
    if(provider!=='yandex-tiles'||!consent||!keyValid)return null;
    const [z,x,y]=k.split('/');
    return 'https://tiles.api-maps.yandex.ru/v1/tiles/?x='+x+'&y='+y+'&z='+z+'&lang=ru_RU&l=map&projection=web_mercator&scale=1&maptype=map&apikey='+encodeURIComponent(yandexKey);
  }
  function start(k,t){
    if(tiles.get(k)!==t||t.state!=='queued')return;
    const src=url(k);if(!src)return;
    t.state='loading';if(provider==='yandex-tiles')lastYandexStart=clock();
    t.img.src=src;
  }
  function pump(){
    if(timer!==null||pane.hidden||provider==='scheme')return;
    const q=[...tiles].find(([,t])=>t.state==='queued');
    if(!q)return;
    if(provider==='osm-standard'){for(const [k,t] of tiles)if(t.state==='queued')start(k,t);return;}
    const delay=Math.max(0,100-(clock()-lastYandexStart));
    if(delay){timer=schedule(()=>{timer=null;pump();},delay);return;}
    start(...q);
    if([...tiles.values()].some(t=>t.state==='queued'))timer=schedule(()=>{timer=null;pump();},100);
  }
  function sync({size,left,top,width,height,enabled}){
    if(!enabled&&provider==='osm-standard'){
      // Preserve successful visible tiles for the legacy hide/show API.
      pane.hidden=true;frameKey=null;
      for(const [k,t] of tiles)if(t.state==='failed')remove(k,t);
      return;
    }
    if(!enabled||provider==='scheme'||(provider==='yandex-tiles'&&!consent)){clear();return;}
    if(![size,left,top,width,height].every(Number.isFinite)||size<=0||width<=0||height<=0){clear();return;}
    pane.hidden=false;
    const signature=[provider,size,left,top,width,height].join('|');
    if(frameKey===signature)return;
    frameKey=signature;
    const zoom=Math.max(4,Math.min(16,Math.round(Math.log2(size/256)))),n=2**zoom,span=size/n;
    const fx=Math.max(0,Math.floor(-left/span)),tx=Math.min(n-1,Math.floor((width-left-1)/span));
    const fy=Math.max(0,Math.floor(-top/span)),ty=Math.min(n-1,Math.floor((height-top-1)/span));
    const visible=new Set();
    for(let y=fy;y<=ty;y++)for(let x=fx;x<=tx;x++){
      const k=zoom+'/'+x+'/'+y;visible.add(k);
      let t=tiles.get(k);
      if(!t){
        const img=doc.createElement('img');img.alt='';img.draggable=false;img.decoding='async';img.referrerPolicy='origin';
        t={img,state:'queued'};
        const done=state=>{if(tiles.get(k)!==t)return;t.state=state;img.classList.toggle('loaded',state==='loaded');updateStatus();};
        t.load=()=>done('loaded');t.error=()=>done('failed');
        img.addEventListener('load',t.load,{once:true});img.addEventListener('error',t.error,{once:true});
        tiles.set(k,t);pane.append(img);
      }
      const x1=Math.round(left+x*span),y1=Math.round(top+y*span);
      const layout='left:'+x1+'px;top:'+y1+'px;width:'+(Math.round(left+(x+1)*span)-x1)+'px;height:'+(Math.round(top+(y+1)*span)-y1)+'px';
      if(t.layout!==layout){t.img.style.cssText=layout;t.layout=layout;}
    }
    for(const [k,t] of tiles)if(!visible.has(k))remove(k,t);
    updateStatus();pump();
  }
  return {sync,select,status:()=>status,provider:()=>provider,available:()=>keyValid,dispose:clear};
}

export function createTileLayer(pane, onChange, options) {
  return createProviderTileLayer(pane,onChange,options);
}
