import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pilotPages,normalize} from './unified-navigation.mjs';
for(const path of pilotPages){const html=await readFile(new URL('../'+path,import.meta.url),'utf8');assert.equal(normalize(html,path),html,path+' navigation is reproducible');}
console.log('Unified navigation: '+pilotPages.length+' pilot pages');
