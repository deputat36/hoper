import assert from 'node:assert/strict';

export async function checkVideoLinks(browser,base,width){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,
  ignoreHTTPSErrors:true,locale:'ru-RU'});
 const source='https://vkvideo.ru/video5052803_456239131';
 let sourceVisits=0,otherExternal=0;
 try{
  await context.route('**/*',route=>{
   const url=route.request().url();
   if(url.startsWith(base+'/'))return route.continue();
   if(url===source){sourceVisits++;return route.fulfill({contentType:'text/plain',body:'VK destination'});}
   if(/vkvideo\.ru|vk\.com|vk\.ru/.test(url))otherExternal++;
   return route.abort();
  });
  const page=await context.newPage();
  for(const [path,jump,sectionTitle] of [
   ['/marshruty/varvarino-nature/','К видео по маршруту','Видео по маршруту'],
   ['/mesta/hoper-legends-trail/','Видео','Видео о месте']
  ]){
   const before=sourceVisits;
   assert.equal((await page.goto(base+path)).status(),200);
   await page.getByRole('link',{name:jump,exact:true}).and(page.locator('a[href="#videos-h"]')).click();
   assert.equal(new URL(page.url()).hash,'#videos-h');
   if(path.startsWith('/marshruty/'))assert.equal(await page.evaluate(()=>document.activeElement.id),'videos-h');
   const section=page.getByRole('region',{name:sectionTitle});
   assert.match(await section.locator('.vk-video-credit').innerText(),/Алишер Шарипов/);
   assert.equal(await section.locator('iframe,[data-vk-video-play]').count(),0);
   assert.equal(sourceVisits,before);
   const external=section.getByRole('link',{name:/Смотреть в VK Видео/});
   assert.equal(await external.getAttribute('href'),source);
   const [tab]=await Promise.all([context.waitForEvent('page'),external.click()]);
   await tab.waitForLoadState();
   assert.equal(tab.url(),source);
   assert.equal(sourceVisits,before+1);
   await tab.close();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));
  }
  assert.equal(otherExternal,0);
 }finally{await context.close();}
}
