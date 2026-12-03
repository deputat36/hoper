// Canonical address for offline generators. CNAME remains the single deployment setting.
import {readFileSync} from 'node:fs';
import {domainToASCII} from 'node:url';
export function siteOrigin(cname){
 const host=domainToASCII(cname.trim().toLowerCase());
 if(!host||host.length>253||!host.includes('.')||!host.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))throw Error('Invalid CNAME host');
 // Never accept credentials, URL paths, ports, comments or whitespace as part of the setting.
 if(/[\s/:@?#\\]/.test(cname.trim()))throw Error('Invalid CNAME host');
 return 'https://'+host;
}
export const domain=siteOrigin(readFileSync(new URL('../CNAME',import.meta.url),'utf8'));
// Historical address is explicitly retained only for removing stale generated sitemap entries.
export const previousDomain='https://prikhoperye.tosborisoglebsk.ru';
const escapeRegex=s=>s.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
export function generatedSitemapPattern(pathPattern,origin=domain){
 return new RegExp('<url><loc>(?:'+[...new Set([previousDomain,origin])].map(escapeRegex).join('|')+')'+pathPattern+'</loc></url>','g');
}
