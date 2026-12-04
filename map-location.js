import { earthRadiusKm } from './basemap.js?v=performance-1';
import { hasMapPoint } from './trip.js?v=storage-status-1';
import { recommendationHolds } from './trip-readiness.js?v=2';

export function validLocation(p) {
  return Boolean(p && [p.lat,p.lon,p.accuracy].every(Number.isFinite) &&
    Math.abs(p.lat)<=90 && Math.abs(p.lon)<=180 && p.accuracy>=0);
}

export function distanceBetween(a,b) {
  const rad=Math.PI/180;
  const dLat=(b.lat-a.lat)*rad,dLon=(b.lon-a.lon)*rad;
  const h=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLon/2)**2;
  return 2*earthRadiusKm*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}

export function nearbyPlaces(location,places,{radius=30,limit=12}={}) {
  if(!validLocation(location)) return [];
  return places.filter(place=>!recommendationHolds.has(place.id)&&hasMapPoint(place)).map(place=>({place,km:distanceBetween(location,place)}))
    .filter(row=>row.km<=radius).sort((a,b)=>a.km-b.km||a.place.id.localeCompare(b.place.id)).slice(0,limit);
}
