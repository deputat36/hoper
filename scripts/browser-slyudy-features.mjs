import assert from 'node:assert/strict';
export default async function(browser,base,width){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,ignoreHTTPSErrors:true,locale:'ru-RU'});
 try{
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await context.newPage();
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00+03:00'));
  const id='repnoe-slyudyanochka',path='/mesta/'+id+'/';
  await page.goto(base+path);
  const insights=page.locator('[data-place-insights="'+id+'"]');
  await insights.waitFor();
  assert.match(await insights.innerText(),/Баня/);
  assert.match(await insights.innerText(),/Беседка/);
  assert.match(await insights.innerText(),/Детская площадка/);
  assert.match(await insights.innerText(),/Бесплатная парковка/);
  assert.doesNotMatch(await insights.innerText(),/Бассейн/);
  await page.goto(base+'/poisk/?q='+encodeURIComponent('отдых с ночлегом'));
  await page.locator('#portal-results a[href="/temy/nochleg/"]').click();
  await page.getByRole('link',{name:'Отдых с ночлегом',exact:true}).click();
  await page.getByRole('link',{name:'Найти отдых с ночлегом в каталоге'}).click();
  await page.locator('#card-grid h3 a[href="'+path+'"]').waitFor();
  assert.deepEqual((await page.locator('#card-grid .place-card h3 a').evaluateAll(as=>as.map(a=>a.pathname))).sort(),[
   '/mesta/chigorak-lepota/',path
  ]);
  await page.goto(base+'/podborki/parking/');
  await page.locator('#collection-results a[href="'+path+'"]').waitFor();
  await page.goto(base+'/podborki/bath/');
  await page.locator('#collection-results a[href="'+path+'"]').waitFor();
  await page.goto(base+'/podborki/pool/');
  await page.waitForFunction(()=>/по данным|Сейчас нет/.test(document.getElementById('collection-status').textContent));
  assert.equal(await page.locator('#collection-results a[href="'+path+'"]').count(),0);
  const query=encodeURIComponent('Слюдяночка');
  await page.goto(base+'/?q='+query+'&feature=sauna#catalog');
  await page.locator('#card-grid h3 a[href="'+path+'"]').waitFor();
  await page.goto(base+'/?q='+query+'&feature=pool#catalog');
  await page.locator('#empty-state').waitFor();
  assert.equal(await page.locator('#card-grid h3 a[href="'+path+'"]').count(),0);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));
 }finally{await context.close();}
}
