import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {publicNavigationPages,normalize} from './unified-navigation.mjs';
const pages=await publicNavigationPages();
for(const path of pages){const html=await readFile(new URL('../'+path,import.meta.url),'utf8');assert.equal(normalize(html,path),html,path+' navigation is reproducible');}
console.log('Unified navigation: '+pages.length+' public pages');
