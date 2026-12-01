import {validateRelations,relationLabels} from '../relation-core.js';
import defaultRegistry from '../data/entity-registry.js';
import { resolvePlaceProfileKey } from './place-types.mjs';
import {validateEvents} from '../event-core.js';
import {providerRows} from './provider-core.mjs';
import {navigationRows} from './navigation-core.mjs';
import {mediaRows} from './media-core.mjs';
import {historicalRows} from './history-core.mjs';
import {timelineRows} from './timeline-core.mjs';
import {articleRows} from './article-core.mjs';
import {validateVideoCatalog,parseVkVideoSource} from '../vk-videos.js';

const fail = message => { throw new Error('Entity core: ' + message); };
const key = (...parts) => JSON.stringify(parts);
const validId = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const relationTypes = new Set(Object.keys(relationLabels));
const symmetric = new Set(['related_activity', 'historical_connection', 'nearby', 'same_museum']);

/**
 * Read-only projection over the existing catalogue and editorial facts.
 * The graph is not a publication manifest: preserve route publication flags.
 * Geographic nodes reproduce catalogue labels, not verified municipal registers.
 */
export function buildEntityGraph(catalog, visits, registry = defaultRegistry, { strict = false, eventCatalog = null, providerCatalog = null, navigationCatalog = null, mediaCatalog = null, historicalCatalog = null, timelineCatalog = null, articleCatalog = null } = {}) {
  validateRelations(catalog,visits);
  if (registry.schemaVersion !== 1) fail('unsupported schema version');
  const nodes = new Map(), edges = [], edgeKeys = new Set(), issues = [];
  const regions = new Map(), areas = new Map(), localities = new Map();
  const addNode = node => {
    if (!validId(node.id) || nodes.has(node.id) || !node.label?.trim()) fail('invalid or duplicate node ' + node.id);
    nodes.set(node.id, node);
  };
  const addEdge = edge => {
    if (!nodes.has(edge.from) || !nodes.has(edge.to) || edge.from === edge.to) fail('invalid edge ' + JSON.stringify(edge));
    const endpoints = symmetric.has(edge.type) ? [edge.from, edge.to].sort() : [edge.from, edge.to];
    const edgeKey = key(edge.type, ...endpoints, edge.position ?? null);
    if (edgeKeys.has(edgeKey)) fail('duplicate edge ' + edgeKey);
    edgeKeys.add(edgeKey);
    edges.push(edge);
  };
  const addLookup = (lookup, k, id) => {
    if (lookup.has(k)) fail('duplicate geographic label tuple ' + k);
    lookup.set(k, id);
  };

  for (const region of registry.regions) {
    addNode({ id: region.id, kind: 'region', label: region.name });
    addLookup(regions, region.name, region.id);
  }
  for (const area of registry.areas) {
    if (nodes.get(area.regionId)?.kind !== 'region') fail('invalid region parent for ' + area.id);
    addNode({ id: area.id, kind: 'area', label: area.name });
    addLookup(areas, key(area.regionId, area.name), area.id);
    addEdge({ from: area.id, to: area.regionId, type: 'part_of', origin: 'catalogue' });
  }
  for (const locality of registry.localities) {
    if (nodes.get(locality.areaId)?.kind !== 'area' || locality.kind !== 'catalog_label') fail('invalid locality parent/type for ' + locality.id);
    addNode({ id: locality.id, kind: 'catalog_locality', label: locality.name });
    addLookup(localities, key(locality.areaId, locality.name), locality.id);
    addEdge({ from: locality.id, to: locality.areaId, type: 'part_of', origin: 'catalogue' });
  }

  const placeIds = new Set(catalog.places.map(place => place.id));
  for (const id of Object.keys(registry.placeProfiles)) {
    if (!placeIds.has(id)) issues.push({ code: 'orphan_profile', id });
  }
  for (const place of catalog.places) {
    const profileKey = resolvePlaceProfileKey(place, registry);
    if (!Object.hasOwn(registry.placeProfiles, place.id) && place.profileKey === undefined) issues.push({ code: 'implicit_profile', id: place.id });
    addNode({ id: place.id, kind: 'place', label: place.name, category: place.category, profileKey, path: place.path, ...(profileKey === 'trail' ? { routeKind: 'nature_route' } : {}) });
    const regionId = regions.get(place.region);
    const areaId = areas.get(key(regionId, place.area));
    const localityId = localities.get(key(areaId, place.locality));
    if (!localityId) issues.push({ code: 'unregistered_geography', id: place.id });
    else addEdge({ from: place.id, to: localityId, type: 'part_of', origin: 'catalogue' });
  }
  for (const route of catalog.routes) {
    addNode({ id: route.id, kind: 'route', label: route.name, path: route.path, routeKind: 'itinerary', published: route.published === true });
    for (const [index, stop] of route.stops.entries()) {
      if (!placeIds.has(stop)) fail('unknown route stop ' + stop);
      addEdge({ from: route.id, to: stop, type: 'route_stop', position: index + 1, origin: 'catalogue' });
    }
  }
  for (const relation of visits.relations ?? []) {
    const { from, to, type, source } = relation;
    if (!placeIds.has(from) || !placeIds.has(to) || !relationTypes.has(type) || !Object.hasOwn(visits.sources, source)) {
      fail('invalid editorial relation ' + JSON.stringify(relation));
    }
    addEdge({ from, to, type, source, origin: 'editorial' });
  }
  if(eventCatalog){
    validateEvents(eventCatalog,catalog);
    for(const [id,event] of Object.entries(eventCatalog.events))addNode({id:'event-'+id,kind:'event',label:event.title});
    for(const session of eventCatalog.occurrences){
      const id='event-occurrence-'+session.id;
      addNode({id,kind:'event_occurrence',label:eventCatalog.events[session.eventId].title,path:'/afisha/#'+session.id,start:session.start,end:session.end,status:session.status});
      addEdge({from:id,to:'event-'+session.eventId,type:'occurrence_of',origin:'events'});
      addEdge({from:id,to:session.venueId,type:'takes_place_at',origin:'events'});
    }
  }
  if(providerCatalog){
    const rows=providerRows(providerCatalog,catalog,visits);
    for(const o of rows.organizations){
      addNode({id:o.id,kind:'organization',label:o.place.name,path:'/uslugi/#'+o.id});
      addEdge({from:o.id,to:o.placeId,type:'associated_place',source:o.source,origin:'providers'});
    }
    for(const s of rows.services){
      addNode({id:s.id,kind:'service',label:s.name,path:'/uslugi/#'+s.id,serviceKind:s.kind});
      addEdge({from:s.providerId,to:s.id,type:s.kind==='activity'?'regulates_activity':'offers',source:s.facts[0].source,origin:'providers'});
      addEdge({from:s.id,to:s.placeId,type:'available_at',source:s.facts[0].source,origin:'providers'});
    }
  }
  if(navigationCatalog){
    for(const point of navigationRows(navigationCatalog,catalog,visits)){
      addNode({id:point.id,kind:'navigation_point',label:point.name,path:point.primary.path+'#'+point.id,pointKind:point.kind,precision:point.coordinates.type,lat:point.lat,lon:point.lon,access:point.access,routable:point.routable});
      for(const id of point.placeIds)addEdge({from:point.id,to:id,type:'orientation_for',source:point.sourceId,origin:'navigation'});
    }
  }
  if(mediaCatalog){
    validateVideoCatalog(mediaCatalog,catalog.places,catalog.routes);
    const media=mediaRows(catalog,mediaCatalog,parseVkVideoSource);
    for(const [id,author] of Object.entries(mediaCatalog.contributors)){
      if(author.publicProfile===true)addNode({id:'author-'+id,kind:'author',label:author.name,path:'/avtory/'+id+'/'});
    }
    for(const m of [...media.photos,...media.videos]){
      addNode({id:m.id,kind:'media',label:m.title,path:m.path,mediaKind:m.kind,rightsMode:m.rights.mode,license:m.rights.license,source:m.kind==='photo'?m.cover.source:m.source});
      for(const p of [...m.places,...m.routes])addEdge({from:m.id,to:p.id,type:'depicts',origin:'media'});
      if(m.kind==='video'&&mediaCatalog.contributors[m.video.contributorId].publicProfile===true)addEdge({from:m.id,to:'author-'+m.video.contributorId,type:'credited_to',origin:'media'});
    }
  }
  if(historicalCatalog){
    for(const person of historicalRows(historicalCatalog,catalog,visits)){
      addNode({id:person.id,kind:'person',label:person.name,path:person.path,role:person.role});
      for(const link of person.links)addEdge({from:person.id,to:link.placeId,type:link.kind,source:link.evidence.source,origin:'history'});
    }
  }
  if(timelineCatalog){for(const e of timelineRows(timelineCatalog,catalog,visits)){
    addNode({id:e.id,kind:'historical_event',label:e.title,path:e.path,year:e.year,precision:e.precision});
    addEdge({from:e.id,to:e.placeId,type:'history_at',source:e.evidence.source,origin:'timeline'});
  }}
  if(articleCatalog){for(const a of articleRows(articleCatalog,catalog,visits,historicalCatalog,timelineCatalog)){
    addNode({id:a.id,kind:'article',label:a.title,path:a.path});
    for(const id of [...a.places.map(p=>p.id),...a.personIds,...a.historyIds,...a.routeIds])addEdge({from:a.id,to:id,type:'article_about',origin:'articles'});
  }}
  if (strict && issues.length) fail(JSON.stringify(issues));
  return { nodes: [...nodes.values()], edges, issues };
}

/** Return outgoing and incoming edges without storing duplicate inverse links. */
export function relatedEntities(graph, id, type) {
  const index = new Map(graph.nodes.map(node => [node.id, node]));
  return graph.edges.filter(edge => (edge.from === id || edge.to === id) && (!type || type === edge.type))
    .map(edge => ({ entity: index.get(edge.from === id ? edge.to : edge.from), edge, direction: edge.from === id ? 'outgoing' : 'incoming' }));
}
