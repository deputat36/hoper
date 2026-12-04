import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import catalog from '../data/catalog.js';
import {placeType,resolvePlaceProfileKey} from '../scripts/place-types.mjs';
import registry from '../data/entity-registry.js';
const policy=JSON.parse(readFileSync(new URL('./quality-profiles.json',import.meta.url),'utf8'));
const used=new Set();
for(const p of catalog.places){
 const key=resolvePlaceProfileKey(p),profile=placeType(p);
 assert(policy[key],p.id+': missing quality profile');
 assert.deepEqual(policy[key].priorities,profile.priorities,p.id+': quality priority drift');
 assert.equal(p.profileKey??registry.placeProfiles[p.id],key,p.id+': missing explicit profile for quality dashboard');
 used.add(key);
}
for(const [key,p] of Object.entries(policy))assert(p.label&&p.priorities.length,key);
console.log('Quality profile parity:',catalog.places.length,'places /',used.size,'active profiles');
