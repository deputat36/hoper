import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import catalog from '../data/catalog.js';
import { hasMapPoint } from '../trip.js';

let coordinateCount = 0;
for (const place of catalog.places) {
  const file = new URL(`../mesta/${place.id}/index.html`, import.meta.url);
  const html = await readFile(file, 'utf8');
  const script = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(script, `${place.id}: missing JSON-LD`);

  const [placeNode] = JSON.parse(script[1])['@graph'];
  assert.equal(new URL(placeNode.url).pathname, place.path, `${place.id}: JSON-LD page mismatch`);
  assert.equal(placeNode.address?.streetAddress ?? '', place.address ?? '',
    `${place.id}: JSON-LD streetAddress differs from the catalogue`);

  // Some cards intentionally omit coordinates even when the map has a point.
  if (!Object.hasOwn(placeNode, 'geo')) continue;
  assert.ok(hasMapPoint(place), `${place.id}: JSON-LD exposes coordinates without a catalogue map point`);
  assert.equal(placeNode.geo?.latitude, place.lat, `${place.id}: JSON-LD latitude differs from the catalogue`);
  assert.equal(placeNode.geo?.longitude, place.lon, `${place.id}: JSON-LD longitude differs from the catalogue`);
  coordinateCount++;
}

console.log(`Place JSON-LD: checked ${catalog.places.length} addresses and ${coordinateCount} coordinate pairs against the catalogue.`);
