import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import search from '../data/search-index.js';
import sources from '../data/place-sources.js';
import {canNavigate,hasMapPoint,routePoints} from '../trip.js';

const id='balashov-koleso-vremeni';
const place=catalog.places.find(p=>p.id===id);
const bad=/9 Января|51\.556936|43\.18286|institutes\/97721/i;
assert.equal(place.address,'Переулок Гагарина, 2');
assert.equal(place.access,'schedule');
assert.deepEqual([place.lat,place.lon,place.distanceKm,place.nav],[null,null,null,false]);
assert(!canNavigate(place)&&!hasMapPoint(place));
assert.deepEqual(routePoints([place]),[]);
for(const entry of [place,sources[id],search.find(r=>r.path===place.path)]) {
 assert(entry&&!bad.test(JSON.stringify(entry)));
}
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const page=await read('mesta/'+id+'/index.html');
assert(!bad.test(page));
assert(page.includes('<link rel="canonical" href="https://prikhoperye.tosborisoglebsk.ru'+place.path+'">'));
const schema=JSON.parse(page.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
const node=schema['@graph'].find(r=>r['@type']==='Place');
assert.equal(node.address.streetAddress,place.address);
assert(!node.geo);
const csv=(await read('data/places.csv')).split('\n'+id+';')[1].split('\r\n')[0];
assert(csv.includes(place.address+';;;;Уточняется')&&!bad.test(csv));
console.log('Balashov children’s library: identity, navigation, discovery and published metadata passed.');
