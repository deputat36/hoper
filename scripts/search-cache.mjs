import {createHash} from 'node:crypto';

// Content identity for cache invalidation, not a security or integrity check.
// Git's blob format lets us reproduce the same version without invoking Git.
export function contentVersion(text){
 return createHash('sha1').update('blob '+Buffer.byteLength(text,'utf8')+'\0').update(text,'utf8').digest('hex');
}
function replaceOne(text,pattern,replacement,label){
 const matches=[...text.matchAll(pattern)];
 if(matches.length!==1)throw Error('Expected exactly one '+label+'; found '+matches.length);
 return text.replace(pattern,replacement);
}
export function versionSearchAssets(index,module,html){
 const indexVersion=contentVersion(index);
 const nextModule=replaceOne(module,/import\('\.\/data\/search-index\.js\?v=[a-zA-Z0-9-]+'\)/g,
  "import('./data/search-index.js?v="+indexVersion+"')",'search index import');
 const moduleVersion=contentVersion(nextModule);
 const nextHtml=replaceOne(html,/<script type="module" src="\/search-portal-page\.js\?v=[a-zA-Z0-9-]+"><\/script>/g,
  '<script type="module" src="/search-portal-page.js?v='+moduleVersion+'"></script>','search page script');
 return {module:nextModule,html:nextHtml,indexVersion,moduleVersion};
}
