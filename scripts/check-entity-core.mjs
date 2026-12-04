import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import catalog from '../data/catalog.js';
import registry from '../data/entity-registry.js';
import videoCatalog from '../data/videos.js';
import { resolvePlaceProfileKey } from './place-types.mjs';
import { buildEntityGraph, relatedEntities } from './entity-core.mjs';

const visits = JSON.parse(await readFile(new URL('../data/place-visits.json', import.meta.url), 'utf8'));
const eventCatalog=JSON.parse(await readFile(new URL('../data/events.json',import.meta.url),'utf8'));
const providerCatalog=JSON.parse(await readFile(new URL('../data/providers.json',import.meta.url),'utf8'));
const navigationCatalog=JSON.parse(await readFile(new URL('../data/navigation-points.json',import.meta.url),'utf8'));
const historicalCatalog=JSON.parse(await readFile(new URL('../data/historical-people.json',import.meta.url),'utf8'));
const timelineCatalog=JSON.parse(await readFile(new URL('../data/historical-timeline.json',import.meta.url),'utf8'));
const articleCatalog=JSON.parse(await readFile(new URL('../data/articles.json',import.meta.url),'utf8'));
const graph = buildEntityGraph(catalog, visits, registry, { strict: true,eventCatalog,providerCatalog,navigationCatalog,mediaCatalog:videoCatalog,historicalCatalog,timelineCatalog,articleCatalog });
assert.equal(graph.nodes.filter(n=>n.kind==='article').length,articleCatalog.articles.length);
for(const a of articleCatalog.articles)for(const id of [...new Set(a.sections.flatMap(s=>s.facts.map(f=>f.placeId))),...a.personIds,...a.historyIds,...a.routeIds])assert(relatedEntities(graph,id,'article_about').some(r=>r.entity.id===a.id));
assert.equal(graph.nodes.filter(n=>n.kind==='historical_event').length,timelineCatalog.events.length);
for(const e of timelineCatalog.events)assert(relatedEntities(graph,e.placeId,'history_at').some(r=>r.entity.id===e.id));
assert.equal(graph.nodes.filter(n=>n.kind==='person').length,historicalCatalog.people.length);
for(const p of historicalCatalog.people)for(const l of p.links)assert(relatedEntities(graph,l.placeId,l.kind).some(r=>r.entity.id===p.id));
assert.equal(graph.nodes.filter(n=>n.kind==='media'&&n.mediaKind==='photo').length,new Set(catalog.places.flatMap(p=>[...(p.cover?[p.cover]:[]),...(p.gallery??[])].map(photo=>photo.asset))).size);
for(const p of catalog.places)for(const photo of [...(p.cover?[p.cover]:[]),...(p.gallery??[])])assert(relatedEntities(graph,p.id,'depicts').some(r=>r.entity.id==='media-photo-'+photo.asset));
assert.equal(graph.nodes.filter(n=>n.kind==='navigation_point').length,navigationCatalog.points.length);
for(const p of navigationCatalog.points){assert.deepEqual(relatedEntities(graph,p.id,'orientation_for').map(r=>r.entity.id),p.placeIds);assert.equal(graph.nodes.find(n=>n.id===p.id).routable,false);}
assert.equal(graph.nodes.filter(n=>n.kind==='organization').length,providerCatalog.organizations.length);
assert.equal(graph.nodes.filter(n=>n.kind==='service').length,providerCatalog.services.length);
for(const s of providerCatalog.services){assert.equal(relatedEntities(graph,s.id,s.kind==='activity'?'regulates_activity':'offers')[0].entity.id,s.providerId);assert.equal(relatedEntities(graph,s.id,'available_at')[0].entity.id,s.placeId);}
assert.equal(graph.nodes.filter(n=>n.kind==='event').length,Object.keys(eventCatalog.events).length);
assert.equal(graph.nodes.filter(n=>n.kind==='event_occurrence').length,eventCatalog.occurrences.length);
for(const session of eventCatalog.occurrences){
  const id='event-occurrence-'+session.id;
  assert.equal(relatedEntities(graph,id,'occurrence_of')[0].entity.id,'event-'+session.eventId);
  assert.equal(relatedEntities(graph,id,'takes_place_at')[0].entity.id,session.venueId);
  assert(relatedEntities(graph,session.venueId,'takes_place_at').some(x=>x.entity.id===id));
}
assert.equal(graph.issues.length, 0);
assert.equal(graph.nodes.filter(node => node.kind === 'place').length, catalog.places.length);
assert.equal(graph.nodes.filter(node => node.kind === 'route').length, catalog.routes.length);
for (const place of catalog.places) {
  assert.equal(resolvePlaceProfileKey({ ...place, name: 'Новое название' }, registry), resolvePlaceProfileKey(place, registry), place.id);
  assert.equal(relatedEntities(graph, place.id, 'part_of').length, 1, place.id);
}
for (const place of catalog.places) {
  const node = graph.nodes.find(n => n.id === place.id);
  assert.equal(node.routeKind, resolvePlaceProfileKey(place, registry) === 'trail' ? 'nature_route' : undefined);
}
for (const route of catalog.routes) {
  assert.equal(graph.nodes.find(n => n.id === route.id).routeKind, 'itinerary');
  const stops = relatedEntities(graph, route.id, 'route_stop').sort((a, b) => a.edge.position - b.edge.position);
  assert.deepEqual(stops.map(stop => stop.entity.id), route.stops, route.id);
  assert.equal(graph.nodes.find(node => node.id === route.id).published, route.published === true, route.id);
}
for (const edge of visits.relations ?? []) {
  assert(relatedEntities(graph, edge.from, edge.type).some(item => item.entity.id === edge.to && item.direction === 'outgoing'));
  assert(relatedEntities(graph, edge.to, edge.type).some(item => item.entity.id === edge.from && item.direction === 'incoming'));
}
if (visits.relations?.length) {
  const first = visits.relations[0];
  assert.throws(() => buildEntityGraph(catalog, { ...visits, relations: [...visits.relations, first] }, registry), /duplicate or inverse relation/);
  assert.throws(() => buildEntityGraph(catalog, { ...visits, relations: [{ ...first, source: '__missing_source__' }] }, registry), /invalid endpoints, type or source/);
}
const registered = catalog.places.find(place => Object.hasOwn(registry.placeProfiles, place.id) && place.profileKey === undefined);
if (registered) {
  const incomplete = { ...registry, placeProfiles: { ...registry.placeProfiles } };
  delete incomplete.placeProfiles[registered.id];
  assert(buildEntityGraph(catalog, visits, incomplete).issues.some(issue => issue.id === registered.id && issue.code === 'implicit_profile'));
  assert.throws(() => buildEntityGraph(catalog, visits, incomplete, { strict: true }), /implicit_profile/);
  assert.throws(() => resolvePlaceProfileKey({ ...registered, profileKey: '__conflict__' }, registry), /conflicting explicit profile keys/);
}
console.log(`Entity core: ${graph.nodes.length} nodes, ${graph.edges.length} edges; strict coverage and regression checks passed.`);
