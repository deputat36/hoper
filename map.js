import { createTileLayer, earthRadiusKm, rangeRing, worldPosition } from './basemap.js?v=provider-1';

import { nearbyPlaces, validLocation, distanceBetween } from './map-location.js?v=provider-1';
import { hasMapPoint } from './trip.js?v=storage-status-1';

export function createMap({ canvas, tiles, pins, out, preview, renderPreview, areaToggle, areaList, areaStatus, areaResults, areaClose, legendToggle, legend, legendOptions, legendClose, categories, nearbyToggle, nearbyList, nearbyResults, nearbyStatus, nearbyClose, nearbyRadius, nearbyMore, attribution, yandexAttribution, yandexKey='', status, center, placeLink, escape, icon, onViewChange = () => {} }) {
  // Allocate the canvas context only when the map has a visible drawing area.
  let ctx, rings;
  const centerWorld = worldPosition(center);
  const worldKm = 2 * Math.PI * earthRadiusKm * Math.cos(center.lat * Math.PI / 180);
  const zero = { x: 0, y: 0 };
  const view = { x: 0, y: 0, zoom: 1 };

  const messages = { partial:'Карта дорог загружена не полностью. Метки доступны', loading:'Загружаем карту дорог', unavailable:'Карта дорог недоступна. Показана схема', scheme:'Схема по координатам' };
  const basemap = createTileLayer(tiles, () => {if(!pendingFrame) drawCanvas(frame());}, {yandexKey});
  let places = [];
  let sourcePlaces = [];
  let mapCategory = 'all';
  let legendKey = null;
  let groups = [];
  let pinNodes=new Map();
  const projectedPlaces=new WeakMap();
  function projected(place){let p=projectedPlaces.get(place);if(!p){p=project(place);projectedPlaces.set(place,p);}return p;}
  let order = new Map();
  let road = [];
  let selected = null;
  let selectionIds = [];
  let activePlace = null;
  let dragMoved = false;
  let needsFit = true;
  const pointers = new Map();
  let gestureStart = null;
  let pendingFrame;
  let showBasemap = true;
  let visiblePlaces = [];
  let visibleKey = null;
  let visitorLocation = null;
  let preLocationView = null;
  let nearbyKey = null;
  let nearbyLimit = 12;
  let nearbyMatches = [];
  const radiusOptions = [1,3,5,10,20,30,50,100];
  const nearbyDistanceFormat = new Intl.NumberFormat('ru',{maximumFractionDigits:1});
  const formatNearbyDistance = km => km<0.1 ? 'менее 100 м' : nearbyDistanceFormat.format(km)+' км';

  function project(place) {
    const world = worldPosition(place);
    return { x: (world.x - centerWorld.x) * worldKm, y: (world.y - centerWorld.y) * worldKm };
  }

  function frame() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const overview = Math.min(width, height) / 232;
    return { width, height, overview, scale: overview * view.zoom };
  }

  function coords(point, f) {
    return { x: f.width / 2 + (point.x + view.x) * f.scale, y: f.height / 2 + (point.y + view.y) * f.scale };
  }

  function path(points, f, close = false) {
    ctx.beginPath();
    points.forEach((point, index) => {
      const { x, y } = coords(point, f);
      if (index) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    if (close) ctx.closePath();
  }

  function label(text, x, y, color = '#365147') {
    ctx.strokeStyle = '#f7f8ee';
    ctx.lineWidth = 3;
    ctx.fillStyle = color;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  }

  function drawCanvas(f) {
    if (!f.width || !f.height) return;
    ctx ??= canvas.getContext('2d');
    if (!ctx) return;
    rings ??= [25, 50, 75, 100].map(km => ({ km, points: rangeRing(center, km).map(project) }));
    const mode = showBasemap ? basemap.status() : 'scheme';
    const isYandex=showBasemap&&basemap.provider()==='yandex-tiles';
    attribution.hidden = !(showBasemap&&!isYandex) && !road.length;
    if(yandexAttribution) yandexAttribution.hidden=!isYandex;
    const message = messages[mode] || '';
    status.hidden = !message;
    if (status.textContent !== message) status.textContent = message;

    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const pixelWidth=Math.round(f.width*ratio),pixelHeight=Math.round(f.height*ratio);
    if(canvas.width!==pixelWidth)canvas.width=pixelWidth;
    if(canvas.height!==pixelHeight)canvas.height=pixelHeight;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0,0,f.width,f.height);
    const middle = coords(zero, f);
    if (mode !== 'online' && mode !== 'partial') {
      ctx.fillStyle = '#ebeee2';
      ctx.fillRect(0, 0, f.width, f.height);
      ctx.save();
      path(rings.at(-1).points, f, true);
      ctx.clip();
      ctx.fillStyle = '#e1ead5';
      ctx.fillRect(0, 0, f.width, f.height);
      ctx.strokeStyle = '#ccd7c1';
      ctx.lineWidth = 0.8;
      ctx.setLineDash([2, 3]);
      for (let n = -100; n <= 100; n += 20) {
        const { x, y } = coords({x:n,y:n}, f);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, f.height);
        ctx.moveTo(0, y);
        ctx.lineTo(f.width, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.font = '600 11px system-ui,sans-serif';
    ctx.textAlign = 'center';
    for (const { km, points } of rings) {
      path(points, f, true);
      ctx.strokeStyle = km === 100 ? '#46674c' : '#647f639c';
      ctx.lineWidth = km === 100 ? 1.6 : 1;
      ctx.setLineDash(km === 100 ? [] : [5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      const edge = coords(points[0], f);
      label(km + ' км', edge.x, edge.y + 14);
    }
    if (road.length > 1) {
      path(road, f);
      ctx.strokeStyle = '#fffaf0';
      ctx.lineWidth = 8;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#1c634b';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'butt';
    }
    ctx.fillStyle = '#244d3c';
    ctx.beginPath();
    ctx.arc(middle.x, middle.y, 4, 0, 2 * Math.PI);
    ctx.fill();
    if (mode !== 'online' && mode !== 'partial') {
      if (!order.size) label('Борисоглебск', middle.x, middle.y + 29);
      const taken = [];
      for (const group of [...groups].sort((a,b) => b.items.length - a.items.length)) {
        const town = group.items[0].locality;
        const x = group.x;
        const y = group.y - 23;
        const w = ctx.measureText(town).width / 2 + 5;
        if (group.items.length < 2 || town === 'Борисоглебск' || town.length > 25) continue;
        if (x-w < 8 || x+w > f.width-8 || y < 12 || taken.some(p => Math.abs(p.y-y)<16 && Math.abs(p.x-x)<p.w+w)) continue;
        if (groups.some(p => p !== group && Math.abs(p.y-y+5)<18 && Math.abs(p.x-x)<w+16)) continue;
        label(town, x, y);
        taken.push({x,y,w});
      }
    }
    if(visitorLocation){
      const p=coords(project(visitorLocation),f);
      const accuracyKm=visitorLocation.accuracy/1000;
      const radius=accuracyKm*f.scale*Math.cos(center.lat*Math.PI/180)/Math.cos(visitorLocation.lat*Math.PI/180);
      if(Number.isFinite(radius)&&radius>0){
        ctx.beginPath();ctx.arc(p.x,p.y,Math.max(3,radius),0,2*Math.PI);
        ctx.fillStyle='#2671cb25';ctx.fill();ctx.strokeStyle='#2671cb80';ctx.lineWidth=1;ctx.stroke();
      }
      ctx.beginPath();ctx.arc(p.x,p.y,8,0,2*Math.PI);ctx.fillStyle='#2472cf';ctx.fill();
      ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
      ctx.textAlign='center';label('Вы здесь',p.x,p.y-14,'#1554a0');
    }
    ctx.textAlign = 'left';
    label('С ↑', 15, 24);
    const latitude = Math.atan(Math.sinh(Math.PI * (1 - 2 * (centerWorld.y - view.y / worldKm))));
    const pixelsPerKm = f.scale * Math.cos(center.lat * Math.PI / 180) / Math.cos(latitude);
    const km = [0.25,0.5,1,2,5,10,20,25,50,100].filter(n => n * pixelsPerKm < 106).at(-1) || 0.25;
    ctx.beginPath();
    ctx.moveTo(15, f.height-18);
    ctx.lineTo(15+km*pixelsPerKm, f.height-18);
    ctx.strokeStyle='#f7f8ee';
    ctx.lineWidth=4;
    ctx.stroke();
    ctx.strokeStyle='#244d3c';
    ctx.lineWidth=1.3;
    ctx.stroke();
    label(km < 1 ? km * 1000 + ' м' : km + ' км', 15, f.height-25);
  }

  function drawPins(f) {
    groups = [];
    const cells=new Map();
    // Search only adjacent cells, while retaining the original first-group
    // clustering rule. This keeps existing cluster semantics deterministic.
    for (const place of places) {
      const p = coords(projected(place), f);
      if (p.x < -15 || p.y < -15 || p.x > f.width+15 || p.y > f.height+15) continue;
      const cx=Math.floor(p.x/31),cy=Math.floor(p.y/31);
      let match=null;
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
        for(const g of cells.get((cx+dx)+':'+(cy+dy))||[]){
          if((!match||g.index<match.index)&&Math.hypot(p.x-g.x,p.y-g.y)<31)match=g;
        }
      }
      if(match)match.items.push(place);
      else{
        const g={x:p.x,y:p.y,items:[place],index:groups.length};
        groups.push(g);
        const key=cx+':'+cy;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(g);
      }
    }
    const next=new Map();
    for(const {x,y,items,index} of groups){
      const first=items[0],cluster=items.length>1;
      const approximate=items.every(place=>place.precision==='locality');
      const localities=new Set(items.map(place=>[place.region,place.area,place.locality].join('|')));
      const count=items.length;
      const noun=count%100>=11&&count%100<=14?'мест':count%10===1?'место':count%10>=2&&count%10<=4?'места':'мест';
      const caption=(cluster?(localities.size===1?first.locality+' · ':'')+count+' '+noun:first.name)+(approximate?' · ориентир':'');
      const css=['map-pin',cluster?'cluster':'',approximate?'approximate':'',order.size?'itinerary':''].filter(Boolean).join(' ');
      const key=items.map(p=>p.id).join('|');
      let node=pinNodes.get(key);
      if(!node){
        node=document.createElement('button');node.type='button';
        node.setAttribute('aria-controls','map-preview');
      }
      const set=(name,value)=>{if(node.getAttribute(name)!==value)node.setAttribute(name,value);};
      set('class',css);set('data-pin',String(index));set('aria-label',caption);set('title',caption);
      set('aria-expanded',String(items.some(p=>p.id===selected)));
      set('style','left:'+Math.round(x)+'px;top:'+Math.round(y)+'px;--tone:var(--'+first.category+')');
      const content=String(cluster?items.length:order.get(first.id)||icon(first.category));
      if(node.dataset.pinContent!==content){node.innerHTML=content;node.dataset.pinContent=content;}
      next.set(key,node);
      const at=pins.children[index];
      if(at!==node)pins.insertBefore(node,at||null);
    }
    for(const [key,node] of pinNodes)if(!next.has(key))node.remove();
    pinNodes=next;
  }

  function refresh() {
    const f = frame();
    if (!f.width || !f.height) {
      basemap.sync({ enabled: false });
      return;
    }
    const size = f.scale * worldKm;
    const centerPoint = coords(zero, f);
    basemap.sync({ size, left:centerPoint.x-centerWorld.x*size, top:centerPoint.y-centerWorld.y*size,
      width:f.width, height:f.height, enabled:showBasemap });
    drawPins(f);
    drawCanvas(f);
    positionPreview(f);
    updateVisiblePlaces(f);
    updateNearby();
  }

  function schedule() {
    if (pendingFrame) return;
    pendingFrame = requestAnimationFrame(() => { pendingFrame = null; refresh(); });
  }

  function closeNearby(restoreFocus=false){
    nearbyList.hidden=true;nearbyToggle.setAttribute('aria-expanded','false');
    if(restoreFocus&&!nearbyToggle.hidden) nearbyToggle.focus({preventScroll:true});
  }
  function updateNearby(){
    if(!visitorLocation||nearbyList.hidden) return;
    const requestedRadius=Number(nearbyRadius.value);
    const radius=radiusOptions.includes(requestedRadius)?requestedRadius:30;
    nearbyMatches=nearbyPlaces(visitorLocation,places,{radius,limit:places.length});
    const rows=nearbyMatches.slice(0,nearbyLimit);
    const key=radius+'|'+nearbyMatches.length+'|'+rows.map(({place,km})=>place.id+':'+km.toFixed(5)).join('|');
    if(nearbyKey===key) return;
    nearbyKey=key;
    nearbyStatus.textContent=nearbyMatches.length?'Найдено: '+nearbyMatches.length+' · показано: '+rows.length+' · до '+radius+' км по прямой. Для ориентиров расстояние приблизительное.':'По текущим фильтрам нет мест в пределах '+radius+' км по прямой. Увеличьте радиус или измените фильтры карты.';
    const focused=nearbyResults.contains(document.activeElement)?document.activeElement.dataset.nearbyPlace:null;
    nearbyResults.innerHTML=rows.map(({place,km})=>'<li><button type="button" data-nearby-place="'+escape(place.id)+'">'+icon(place.category)+'<span>'+escape(place.name)+'<small>'+escape(place.locality)+(place.precision==='locality'?' · ориентир':'')+'</small></span><small>'+escape(formatNearbyDistance(km))+'</small></button></li>').join('');
    nearbyMore.hidden=rows.length>=nearbyMatches.length;
    nearbyMore.textContent='Показать ещё '+Math.min(12,nearbyMatches.length-rows.length);
    if(focused) (nearbyResults.querySelector('[data-nearby-place="'+CSS.escape(focused)+'"]')||nearbyRadius).focus({preventScroll:true});
  }
  nearbyRadius.addEventListener('change',()=>{
    nearbyLimit=12;nearbyKey=null;updateNearby();nearbyResults.parentElement.scrollTop=0;
  });
  nearbyMore.addEventListener('click',()=>{
    const previous=nearbyResults.children.length;
    nearbyLimit+=12;updateNearby();
    nearbyResults.children[previous]?.querySelector('button')?.focus({preventScroll:false});
  });
  nearbyToggle.addEventListener('click',()=>{
    if(!visitorLocation) return;
    if(!nearbyList.hidden){closeNearby(true);return;}
    closeAreaList();closeLegend();closePreview();
    nearbyKey=null;nearbyList.hidden=false;nearbyToggle.setAttribute('aria-expanded','true');
    updateNearby();nearbyList.querySelector('h3').focus({preventScroll:true});
  });
  nearbyClose.addEventListener('click',()=>closeNearby(true));
  nearbyResults.addEventListener('click',event=>{
    const button=event.target.closest('[data-nearby-place]');
    if(!button||!visitorLocation) return;
    const id=button.dataset.nearbyPlace;
    if(!nearbyMatches.some(row=>row.place.id===id)) return;
    closeNearby();
    focusPlace(id);
    preview.querySelector('h3 a')?.focus({preventScroll:true});
  });
  function setLocation(point){
    if(!validLocation(point)||point.accuracy>10000||distanceBetween(center,point)>100) return false;
    if(!visitorLocation) preLocationView=snapshot();
    visitorLocation={lat:point.lat,lon:point.lon,accuracy:point.accuracy};
    const p=project(point);
    closePreview();closeAreaList();closeLegend();closeNearby();
    Object.assign(view,{x:clamp(-p.x,-170,170),y:clamp(-p.y,-170,170),zoom:Math.max(7,view.zoom)});
    needsFit=false;refresh();return true;
  }
  function clearLocation(){
    const saved=preLocationView;
    visitorLocation=null;preLocationView=null;nearbyKey=null;closeNearby();
    nearbyResults.replaceChildren();nearbyMatches=[];nearbyLimit=12;nearbyRadius.value='30';nearbyMore.hidden=true;
    if(saved) restore(saved);
  }

  function closeLegend(restoreFocus=false) {
    legend.hidden=true;
    legendToggle.setAttribute('aria-expanded','false');
    if(restoreFocus) legendToggle.focus({preventScroll:true});
  }
  function applyMapCategory() {
    places=mapCategory==='all'?sourcePlaces:sourcePlaces.filter(p=>p.category===mapCategory);
  }
  function updateLegend() {
    const counts=new Map();
    for(const place of sourcePlaces) counts.set(place.category,(counts.get(place.category)||0)+1);
    const label=mapCategory==='all'?'Категории карты':'На карте: '+categories[mapCategory].label;
    legendToggle.querySelector('span').textContent=label;
    if(legend.hidden) return;
    const key=mapCategory+'|'+sourcePlaces.length+'|'+Object.keys(categories).map(id=>counts.get(id)||0).join(',');
    if(key===legendKey) return;
    legendKey=key;
    const focused=legendOptions.contains(document.activeElement)?document.activeElement.dataset.mapCategory:null;
    legendOptions.innerHTML=Object.entries(categories).map(([id,category])=>{
      const count=id==='all'?sourcePlaces.length:counts.get(id)||0;
      return '<button type="button" class="map-legend-option" data-map-category="'+escape(id)+'" aria-pressed="'+(mapCategory===id)+'"'+
        (!count&&id!=='all'&&mapCategory!==id?' disabled':'')+'><span class="map-legend-symbol" style="--tone:var(--'+id+',var(--green))">'+icon(category.icon)+'</span><span>'+escape(category.label)+'</span><small>'+count+'</small></button>';
    }).join('');
    if(focused) (legendOptions.querySelector('[data-map-category="'+CSS.escape(focused)+'"]:not(:disabled)')||legendClose).focus({preventScroll:true});
  }
  legendToggle.addEventListener('click',()=>{
    if(!legend.hidden){closeLegend(true);return;}
    closeNearby();
    closeAreaList();
    closePreview();
    changedView();
    legend.hidden=false;
    legendToggle.setAttribute('aria-expanded','true');
    legendKey=null;
    updateLegend();
    legend.querySelector('h3').focus({preventScroll:true});
  });
  legendClose.addEventListener('click',()=>closeLegend(true));
  legendOptions.addEventListener('click',event=>{
    const button=event.target.closest('[data-map-category]');
    if(!button||button.disabled||!Object.hasOwn(categories,button.dataset.mapCategory)) return;
    mapCategory=button.dataset.mapCategory;
    closePreview();
    applyMapCategory();
    updateLegend();
    refresh();
    changedView();
  });

  function closeAreaList(restoreFocus=false) {
    areaList.hidden=true;
    areaToggle.setAttribute('aria-expanded','false');
    if(restoreFocus) areaToggle.focus({preventScroll:true});
  }
  function updateVisiblePlaces(f) {
    visiblePlaces=places.filter(place=>{
      const p=coords(projected(place),f);
      return p.x>=0&&p.x<=f.width&&p.y>=0&&p.y<=f.height;
    });
    const count=visiblePlaces.length;
    const label='Места в этой области · '+count;
    if(areaToggle.querySelector('span').textContent!==label) areaToggle.querySelector('span').textContent=label;
    if(areaList.hidden) return;
    const key=visiblePlaces.map(p=>p.id).join('|');
    if(key===visibleKey) return;
    visibleKey=key;
    const approximate=visiblePlaces.filter(p=>p.precision==='locality').length;
    areaStatus.textContent=count ? 'По текущим фильтрам: '+count+(approximate?' · ориентировочных меток: '+approximate:'') :
      'В видимой области нет мест по текущим фильтрам. Отдалите или переместите карту.';
    const focused=areaResults.contains(document.activeElement)?document.activeElement.dataset.areaPlace:null;
    areaResults.innerHTML=visiblePlaces.map(place=>'<li><button type="button" data-area-place="'+escape(place.id)+'">'+
      icon(place.category)+'<span>'+escape(place.name)+'<small>'+escape(place.locality)+
      (place.precision==='locality'?' · ориентир':'')+'</small></span>'+icon('arrow')+'</button></li>').join('');
    if(focused) (areaResults.querySelector('[data-area-place="'+CSS.escape(focused)+'"]')||areaClose).focus({preventScroll:true});
  }
  areaToggle.addEventListener('click',()=>{
    if(!areaList.hidden){closeAreaList(true);return;}
    closeNearby();
    closeLegend();
    closePreview();
    changedView();
    areaList.hidden=false;
    areaToggle.setAttribute('aria-expanded','true');
    visibleKey=null;
    updateVisiblePlaces(frame());
    areaList.querySelector('h3').focus({preventScroll:true});
  });
  areaClose.addEventListener('click',()=>closeAreaList(true));
  areaResults.addEventListener('click',event=>{
    const button=event.target.closest('[data-area-place]');
    if(!button) return;
    const place=visiblePlaces.find(p=>p.id===button.dataset.areaPlace);
    if(!place) return;
    closeAreaList();
    selected=place.id;
    activePlace=place.id;
    const group=groups.find(g=>g.items.some(p=>p.id===place.id));
    selectionIds=group?group.items.map(p=>p.id):[place.id];
    pins.querySelectorAll('[data-pin]').forEach((pin,index)=>pin.setAttribute('aria-expanded',String(groups[index]?.items.some(p=>p.id===selected))));
    showPreview(true);
    changedView();
  });

  function selection(items = null) {
    if(order.size){
      const missing=order.size-places.length;
      out.innerHTML='<h3>Остановки маршрута</h3><p>На карте: '+places.length+' из '+order.size+
        (missing?'. Без координат: '+missing+'. Все остановки доступны в редакторе.':'. Откройте редактор, чтобы изменить порядок.')+'</p>';
      return;
    }
    const chosen = items || (order.size ? places : []);
    if (!chosen.length) {
      out.innerHTML = '<h3>Места на карте</h3><p>Выберите метку, чтобы посмотреть краткую информацию о месте.</p>';
      return;
    }
    const localities = [...new Set(chosen.map(place => place.locality))];
    const title = order.size ? 'Остановки маршрута' : localities.length === 1 ? localities[0] : 'Места рядом';
    out.innerHTML = '<h3>' + escape(title) + '</h3><ul>' + chosen.map(place =>
      '<li>' + (order.size ? '<strong>' + order.get(place.id) + '.</strong> ' : '') + placeLink(place) +
      (place.precision === 'locality' ? ' <small>· ориентир</small>' : '') + '</li>').join('') + '</ul>';
  }

  function reset(redraw = true) {
    Object.assign(view,{x:0,y:0,zoom:1});
    closePreview();
    closeAreaList();
    closeLegend();
    if(!redraw){mapCategory='all';applyMapCategory();updateLegend();}
    needsFit = true;
    selection();
    if (redraw) refresh();
  }

  function fit() {
    const f = frame();
    if (!f.overview || !places.length) return;
    const positions = road.length ? road : places.map(project);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const {x, y} of positions) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    view.x = -(left + right) / 2;
    view.y = -(top + bottom) / 2;
    view.zoom = Math.min(27, Math.max(0.65, Math.min(
      (f.width-82)/Math.max(3,right-left), (f.height-98)/Math.max(3,bottom-top)
    )/f.overview));
  }

  const clamp = (value,min,max)=>Math.max(min,Math.min(max,value));
  function pan(dx,dy) {
    const { scale } = frame();
    if (!scale) return;
    view.x = clamp(view.x + dx / scale,-170,170);
    view.y = clamp(view.y + dy / scale,-170,170);
    schedule();
  }

  // Keep the geographic point beneath the previous gesture midpoint beneath
  // the new midpoint, including when the zoom hits its allowed bounds.
  function zoomAt(multiplier, from, to=from) {
    const f=frame();
    if(!f.scale || !Number.isFinite(multiplier) || multiplier<=0) return;
    const next=clamp(view.zoom*multiplier,0.65,48);
    const nextScale=f.overview*next;
    view.x=clamp(view.x+(to.x-f.width/2)/nextScale-(from.x-f.width/2)/f.scale,-170,170);
    view.y=clamp(view.y+(to.y-f.height/2)/nextScale-(from.y-f.height/2)/f.scale,-170,170);
    view.zoom=next;
    schedule();
  }
  function localPoint(event) {
    const rect=pins.getBoundingClientRect();
    return {x:event.clientX-rect.left,y:event.clientY-rect.top};
  }
  function gesture() {
    const [a,b]=pointers.values();
    if(!a) return null;
    if(!b) return {center:a,span:0};
    return {center:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},span:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function fullscreen() {return Boolean(pins.closest('dialog[open]'));}

  function positionPreview(f = frame()) {
    if (!selected) return;
    const group = groups.find(g => g.items.some(place => place.id === selected));
    if (!group) { preview.hidden = true; return; }
    preview.hidden = false;
    if (window.matchMedia('(max-width: 725px)').matches) {
      preview.style.removeProperty('left');
      preview.style.removeProperty('top');
      return;
    }
    const pad = 12;
    const bottom = showBasemap && basemap.provider() === 'yandex-tiles' ? 52 : 32;
    const width = preview.offsetWidth, height = preview.offsetHeight;
    const left = Math.max(pad, Math.min(f.width-width-pad, group.x-width/2));
    const above = group.y-height-20;
    const below = group.y+20;
    const top = above >= pad ? above : Math.max(pad, Math.min(f.height-height-bottom, below));
    preview.style.left = left+'px';
    preview.style.top = top+'px';
  }

  function closePreview(restoreFocus = false) {
    const index = groups.findIndex(g => g.items.some(p => p.id === selected));
    selected = null;
    selectionIds = [];
    activePlace = null;
    preview.hidden = true;
    preview.replaceChildren();
    pins.querySelectorAll('[data-pin]').forEach(button => button.setAttribute('aria-expanded','false'));
    if (restoreFocus) (pins.querySelector('[data-pin="'+index+'"]') || pins).focus({preventScroll:true});
  }

  function showPreview(focus = false, returnPlace = null) {
    const chosen = selectionIds.map(id => places.find(p => p.id === id)).filter(Boolean);
    const place = chosen.find(p => p.id === activePlace);
    if (!chosen.length) { closePreview(); return; }
    const header = '<div class="map-preview-header">'+
      (place && chosen.length>1 ? '<button type="button" data-preview-back>← К списку мест ('+chosen.length+')</button>' :
        '<span>'+(place ? 'Место на карте' : 'Места в группе · '+chosen.length)+'</span>')+
      '<button class="map-preview-close" type="button" data-preview-close aria-label="Закрыть карточку">'+icon('close')+'</button></div>';
    preview.innerHTML = header+(place ? renderPreview(place) :
      '<ul class="map-preview-group">'+chosen.map(p=>'<li><button type="button" data-preview-place="'+escape(p.id)+'">'+
      icon(p.category)+'<span>'+escape(p.name)+'<small>'+escape(p.locality)+(p.precision==='locality'?' · ориентир':'')+'</small></span>'+icon('chevron')+'</button></li>').join('')+'</ul>');
    preview.scrollTop=0;
    positionPreview();
    if (focus && !preview.hidden) {
      const row = returnPlace && preview.querySelector('[data-preview-place="'+CSS.escape(returnPlace)+'"]');
      const target = row || preview.querySelector('[data-preview-place], h3 a') || preview.querySelector('[data-preview-close]');
      target?.focus({preventScroll:true});
      if (row) preview.scrollTop=Math.max(0,row.offsetTop+row.offsetHeight-preview.clientHeight);
    }
  }

  pins.addEventListener('click', event => {
    if(dragMoved && event.detail!==0) {dragMoved=false;return;}
    const button = event.target.closest('[data-pin]');
    if (!button) {
      closePreview(); changedView();
      dragMoved = false;
      return;
    }
    const group = groups[Number(button.dataset.pin)];
    if (!group) return;
    closeNearby();
    closeAreaList();
    closeLegend();
    selected = group.items[0].id;
    selectionIds = group.items.map(p=>p.id);
    activePlace = group.items.length===1 ? selected : null;
    pins.querySelectorAll('[data-pin]').forEach(item => item.setAttribute('aria-expanded', String(item === button)));
    showPreview(event.detail===0);
    changedView();
  });
  preview.addEventListener('click',event=>{
    if(event.target.closest('[data-preview-close]')) { closePreview(true); changedView(); return; }
    if(event.target.closest('[data-preview-back]')) { const previous=activePlace; activePlace=null; showPreview(true,previous); changedView(); return; }
    const button=event.target.closest('[data-preview-place]');
    if(button) { activePlace=button.dataset.previewPlace; selected=activePlace; showPreview(true); changedView(); }
  });
  canvas.parentElement.addEventListener('keydown',event=>{
    if(event.key==='Escape' && !nearbyList.hidden){event.preventDefault();closeNearby(true);return;}
    if(event.key==='Escape' && !legend.hidden){event.preventDefault();closeLegend(true);return;}
    if(event.key==='Escape' && !areaList.hidden){event.preventDefault();closeAreaList(true);return;}
    if(event.key==='Escape' && selected) {
      event.preventDefault();
      closePreview(true);
      changedView();
    }
  });
  pins.addEventListener('keydown', event => {
    if (event.target !== pins) return;
    const deltas = {ArrowUp:[0,38],ArrowDown:[0,-38],ArrowLeft:[38,0],ArrowRight:[-38,0]};
    if (['+','=','-'].includes(event.key)) {
      event.preventDefault();
      const f=frame();zoomAt(event.key==='-'?1/1.4:1.4,{x:f.width/2,y:f.height/2});changedView();return;
    }
    if (!(event.key in deltas)) return;
    event.preventDefault();
    pan(...deltas[event.key]);
    changedView();
  });
  pins.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size>=2) return;
    if(!pointers.size) {
      dragMoved=false;
      if(event.target.closest('button')) return;
    }
    pointers.set(event.pointerId,localPoint(event));
    gestureStart=gesture();
    try {pins.setPointerCapture(event.pointerId);} catch {}
    if(pointers.size===2) dragMoved=true;
    pins.classList.add('dragging');
  });
  pins.addEventListener('pointermove', event => {
    if(!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId,localPoint(event));
    const next=gesture();
    if(!next||!gestureStart) {gestureStart=next;return;}
    const dx=next.center.x-gestureStart.center.x,dy=next.center.y-gestureStart.center.y;
    if(next.span>0&&gestureStart.span>0) {
      dragMoved=true;
      zoomAt(next.span/gestureStart.span,gestureStart.center,next.center);
    } else if(dx||dy) {
      // Small touch jitter must not turn an ordinary tap into a drag.
      if(!dragMoved&&Math.hypot(dx,dy)<4) return;
      dragMoved=true;
      pan(dx,dy);
    }
    gestureStart=next;
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    pins.addEventListener(event, e => {
      if(!pointers.delete(e.pointerId)) return;
      gestureStart=gesture();
      if(!pointers.size) {
        if(dragMoved) changedView();
        pins.classList.remove('dragging');
      }
    });
  }
  // Embedded maps never consume wheel scrolling. In the explicitly expanded
  // map there is no page scroll, so ordinary wheel zoom is expected.
  let wheelTimer;
  pins.addEventListener('wheel',event=>{
    if(!fullscreen() || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?frame().height:1);
    zoomAt(Math.exp(-clamp(delta,-240,240)*0.0025),localPoint(event));
    clearTimeout(wheelTimer);
    wheelTimer=setTimeout(changedView,140);
  },{passive:false});
  pins.addEventListener('dblclick',event=>{
    if(event.target.closest('button')) return;
    event.preventDefault();
    zoomAt(1.6,localPoint(event));
    changedView();
  });
  new ResizeObserver(() => { if (places.length) schedule(); }).observe(canvas);

  // A snapshot belongs to this browser history entry, not to the shared URL.
  function snapshot() {
    return {version:1,x:view.x,y:view.y,zoom:view.zoom,showBasemap,provider:basemap.provider(),selected,selectionIds:[...selectionIds],activePlace,mapCategory};
  }

  function restore(value) {
    if (!value || value.version!==1 ||
        ![value.x,value.y,value.zoom].every(Number.isFinite) ||
        Math.abs(value.x)>170 || Math.abs(value.y)>170 ||
        value.zoom<0.65 || value.zoom>48 || typeof value.showBasemap!=='boolean') return false;
    Object.assign(view,{x:value.x,y:value.y,zoom:value.zoom});
    // A public/history link must not grant Yandex consent.
    const retainYandex=value.showBasemap&&value.provider==='yandex-tiles'&&basemap.provider()==='yandex-tiles';
    if(!retainYandex) basemap.select(value.showBasemap?'osm-standard':'scheme');
    showBasemap=value.showBasemap;
    needsFit=false;
    closePreview();
    closeLegend();
    mapCategory=Object.hasOwn(categories,value.mapCategory)&&!order.size?value.mapCategory:'all';
    applyMapCategory();
    updateLegend();
    const ids=new Set(places.map(p=>p.id));
    if (ids.has(value.selected)) {
      selected=value.selected;
      selectionIds=Array.isArray(value.selectionIds) ?
        [...new Set(value.selectionIds.filter(id=>ids.has(id)))].slice(0,places.length) : [];
      if (!selectionIds.includes(selected)) selectionIds.unshift(selected);
      activePlace=selectionIds.includes(value.activePlace)?value.activePlace:selectionIds.length===1?selected:null;
    }
    refresh();
    if (selected) showPreview();
    return true;
  }

  function changedView() { onViewChange(snapshot()); }

  function focusPlace(id) {
      closeAreaList();
      closeLegend();
      const place=sourcePlaces.find(p=>p.id===id);
      if(!place) return false;
      if(!places.some(p=>p.id===id)){mapCategory='all';applyMapCategory();updateLegend();}
      const point=project(place);
      Object.assign(view,{x:Math.max(-170,Math.min(170,-point.x)),y:Math.max(-170,Math.min(170,-point.y)),zoom:Math.max(7,view.zoom)});
      needsFit=false;
      selected=id; activePlace=id; selectionIds=[id];
      refresh();
      const group=groups.find(g=>g.items.some(p=>p.id===id));
      if(group) selectionIds=group.items.map(p=>p.id);
      showPreview(); changedView();
      return true;
    }

  return {
    snapshot, restore,
    closePanels(){closePreview();closeAreaList();closeLegend();closeNearby();changedView();},
    focusPlace, setLocation, clearLocation,
    draw(rows,{itinerary=false,focus=false,roadPoints=[]}={}) {
      const previous = places;
      const wasItinerary=order.size>0;
      const previousRoad=road;
      sourcePlaces=rows.filter(hasMapPoint);
      if(itinerary){mapCategory='all';closeLegend();}
      legendToggle.hidden=itinerary;
      applyMapCategory();
      updateLegend();
      const changed = places.length !== previous.length || places.some((p,i)=>p.id!==previous[i]?.id);
      order = itinerary ? new Map(rows.map((place,index) => [place.id,index+1])) : new Map();
      road = roadPoints.map(project);
      if (selected && !places.some(p=>p.id===selected)) closePreview();
      selection();
      const newRoad=road.length>0&&(previousRoad.length!==road.length||road.some((p,i)=>p.x!==previousRoad[i]?.x||p.y!==previousRoad[i]?.y));
      if (focus && (needsFit || newRoad || (itinerary?!wasItinerary:changed))) fit();
      needsFit = false;
      refresh();
      if (selected && changed) showPreview();
    },
    reset(redraw=true) { reset(redraw); if(redraw) changedView(); },
    zoom(multiplier) { view.zoom = Math.min(48,Math.max(0.65,view.zoom*multiplier)); refresh(); changedView(); },
    layer(active) { basemap.select(active?'osm-standard':'scheme');showBasemap=active;refresh();changedView(); },
    selectProvider(id,consent=false) {
      if(!basemap.select(id,consent)) return false;
      showBasemap=id!=='scheme';refresh();changedView();return true;
    },
    yandexAvailable:basemap.available
  };
}
