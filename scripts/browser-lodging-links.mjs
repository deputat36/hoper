import assert from 'node:assert/strict';
export default async function(browser,base,width){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,ignoreHTTPSErrors:true,locale:'ru-RU'});
 try{
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await context.newPage();
  const origin='https://prikhoperye.tosborisoglebsk.ru';
  await page.goto(base+'/podborki/');
  await page.getByRole('link',{name:'Где остановиться на ночь',exact:true}).click();
  await page.getByRole('link',{name:'Отдых с ночлегом',exact:true}).click();
  assert.equal(new URL(page.url()).hash,'#stay-leisure');
  const section=page.getByRole('region',{name:'Отдых с возможностью ночлега'});
  const paths=['/mesta/chigorak-lepota/','/mesta/repnoe-slyudyanochka/'];
  assert.deepEqual(await section.locator('h3 a').evaluateAll(as=>as.map(a=>a.pathname)),paths);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));
  for (const path of paths){
   await section.locator('a[href="'+path+'"]').click();
   assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),origin+path);
   await page.locator('.place-visit [data-guide-trip]').waitFor();
   await page.goBack();
   assert.equal(new URL(page.url()).hash,'#stay-leisure');
  }
 }finally{await context.close();}
}
