import { chromium } from 'playwright';
import {appendFile} from 'node:fs/promises';
// Repeatable synthetic startup diagnostic on the local, uncompressed test server.
// It does not claim field Core Web Vitals or real hosting latency.
const base='http://127.0.0.1:8765';
const profiles=[
 {name:'Desktop, local',viewport:{width:1440,height:900},mobile:false,cpu:1,network:null},
 {name:'Mobile, constrained',viewport:{width:390,height:844},mobile:true,cpu:4,network:{offline:false,latency:150,downloadThroughput:1600000/8,uploadThroughput:750000/8,connectionType:'cellular3g'}}
];
const browser=await chromium.launch({headless:true});
const results=[];
try{
 for(const profile of profiles){
  const context=await browser.newContext({viewport:profile.viewport,deviceScaleFactor:1,isMobile:profile.mobile,hasTouch:profile.mobile,serviceWorkers:'block'});
  try{
   // Routing blocks third-party traffic and disables HTTP cache: cold visits only.
   await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
   const page=await context.newPage();
   const cdp=await context.newCDPSession(page);
   await cdp.send('Network.enable');
   await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
   await cdp.send('Emulation.setCPUThrottlingRate',{rate:profile.cpu});
   if(profile.network)await cdp.send('Network.emulateNetworkConditions',profile.network);
   const requestUrls=new Set();
   page.on('request',req=>{if(req.url().startsWith(base+'/'))requestUrls.add(req.url());});
   await page.addInitScript(()=>{
    const state=window.__startupProbe={lcp:null,shifts:[]};
    try{new PerformanceObserver(list=>{for(const entry of list.getEntries())state.lcp=entry.startTime;}).observe({type:'largest-contentful-paint',buffered:true});}catch{}
    try{new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)state.shifts.push({t:e.startTime,v:e.value});}).observe({type:'layout-shift',buffered:true});}catch{}
   });
   const response=await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:90000});
   if(response?.status()!==200)throw Error('Homepage HTTP '+response?.status());
   await page.locator('#card-grid .place-card h3 a').first().waitFor({state:'visible',timeout:90000});
   const catalogReadyMs=await page.evaluate(()=>Math.round(performance.now()));
   await page.evaluate(async()=>{
    await document.fonts.ready;
    const hero=document.querySelector('.hero-figure img');
    if(hero)await hero.decode().catch(()=>{});
   });
   // Two rendering frames and a short observation window; no user input before snapshot.
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await page.waitForTimeout(500);
   const metrics=await page.evaluate(()=>{
    const nav=performance.getEntriesByType('navigation')[0];
    const resources=performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin+'/'));
    const state=window.__startupProbe;
    let cls=0,start=null,last=null,sum=0;
    for(const e of state.shifts){
     if(start===null||e.t-last>1000||e.t-start>5000){start=e.t;sum=0;}
     sum+=e.v;last=e.t;cls=Math.max(cls,sum);
    }
    const paints=performance.getEntriesByType('paint');
    return {fcpMs:Math.round(paints.find(e=>e.name==='first-contentful-paint')?.startTime??0)||null,
      observedLcpMs:state.lcp===null?null:Math.round(state.lcp),observedCls:Number(cls.toFixed(4)),
      transferBytes:(nav?.transferSize??0)+resources.reduce((n,r)=>n+r.transferSize,0),
      resourceEntries:resources.length};
   });
   const row={profile:profile.name,catalogReadyMs,localRequestUrls:requestUrls.size,...metrics};
   results.push(row);console.log('Startup diagnostic '+JSON.stringify(row));
  }finally{await context.close();}
 }
}finally{await browser.close();}
if(process.env.GITHUB_STEP_SUMMARY){
 const lines=['## Synthetic startup diagnostic','Cold Chromium visits on local Python HTTP server (no HTTP compression). Mobile: 1.6 Mbps down, 150 ms latency, 4x CPU slowdown. Observed LCP/CLS are limited to the initial observation window; not field CWV or INP. No timing thresholds.','', '| Profile | Catalog ready ms | FCP ms | Observed LCP ms | Observed CLS | Transfer bytes | Unique local URLs |','|---|---:|---:|---:|---:|---:|---:|',...results.map(r=>'| '+[r.profile,r.catalogReadyMs,r.fcpMs??'n/a',r.observedLcpMs??'n/a',r.observedCls,r.transferBytes,r.localRequestUrls].join(' | ')+' |'),''];
 await appendFile(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
}
