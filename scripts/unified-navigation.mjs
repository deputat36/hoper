import {readFile,writeFile} from 'node:fs/promises';
// Representative pages used by the browser suite.
export const pilotPages=[
  "index.html",
  "mesta/bsk-museum/index.html",
  "mesta/bsk-drama/index.html",
  "mesta/hoper-reserve/index.html",
  "mesta/bsk-belaya-vorona/index.html",
  "marshruty/borisoglebsk-center/index.html",
  "goroda/borisoglebsk/index.html",
  "lyudi/gorky/index.html",
  "stati/changing-city/index.html",
  "afisha/index.html",
  "video/index.html",
  "poisk/index.html"
];
const defs=[["Места","/mesta/"],["Маршруты","/marshruty/"],["Афиша","/afisha/"],["Видео","/video/"],["Поиск","/poisk/"],["Помочь","/pomoch/"]];
export function normalize(html,path){
 const found=[...html.matchAll(/<nav class="site-nav"[^>]*>[\s\S]*?<\/nav>/g)];if(found.length!==1)throw Error("Expected exactly one public navigation: "+path);
 const prev=found[0][0];
 const links=defs.map(([label,href])=>{const target=path==="index.html"&&href==="/mesta/"?"#catalog":href;const current=path===href.slice(1)+"index.html"?' aria-current="page"':"";return `<a href="${target}"${current}>${label}</a>`;}).join("");
 let next=html.replace(prev,`<nav class="site-nav" aria-label="Основная навигация" data-unified-navigation="v1">${links}</nav>`);
 if(prev.includes('href="/avtory/"')&&!next.includes('href="/avtory/"')){
  const footer=next.match(/<footer class="site-foot"[\s\S]*?<\/footer>/)?.[0];if(!footer||!footer.includes("</nav>"))throw Error("No footer nav "+path);
  next=next.replace(footer,footer.replace("</nav>",'<a href="/avtory/">Авторы</a></nav>'));
 }
 return next.replace(/<a class="header-trip" href="\/#planner">(?:<span>)?Мой маршрут(?:<\/span>)?<\/a>/,"<a class=\"header-trip\" href=\"/#planner\" aria-label=\"Мой маршрут\"><svg class=\"icon\" aria-hidden=\"true\" viewBox=\"0 0 24 24\"><path d=\"M6 18H5a3 3 0 0 1 0-6h14a3 3 0 0 0 0-6h-1M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm12 12a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg><span>Мой маршрут</span></a>");
}
export async function publicNavigationPages(){
  const sitemap = await readFile(new URL('../sitemap.xml',import.meta.url),'utf8');
  const pages = Array.from(sitemap.matchAll(/<loc>https:\/\/[^/]+(\/(?:[a-z0-9-]+\/)*)<\/loc>/g),
    ([, path]) => path.slice(1)+'index.html');
  if (pages.length !== (sitemap.match(/<loc>/g) ?? []).length || !pages.includes('index.html')) {
    throw Error('Unexpected public sitemap paths');
  }
  // These public tools are intentionally excluded from the sitemap.
  return [...new Set([...pages,'poisk/index.html','sravnenie/index.html'])];
}

export async function buildUnifiedNavigation(){
  for(const path of await publicNavigationPages()){const url=new URL('../'+path,import.meta.url);const before=await readFile(url,'utf8');const after=normalize(before,path);if(after!==before)await writeFile(url,after);}
}
