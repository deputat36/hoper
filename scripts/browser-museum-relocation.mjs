import assert from 'node:assert/strict';
export default async function(browser,base,width){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,ignoreHTTPSErrors:true,locale:'ru-RU'});
 try {
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await context.newPage();
  const old='/mesta/vg-tepikinskaya-museum/',current='/mesta/vg-levykinsky-gorodok/';
  assert.equal((await page.goto(base+old)).status(),200);
  const transition=page.getByRole('link',{name:'Открыть действующую площадку',exact:true});
  assert.equal(await transition.getAttribute('href'),current);
  assert.match(await page.locator('.place-visit').innerText(),/Музей переехал/);
  assert.equal(await page.locator('a[href="'+current+'"]').count(),1);
  await transition.click();
  const history=page.locator('#guide-content section[aria-labelledby="relations-h"]');
  assert.match(await history.innerText(),/Прежняя площадка музея/);
  await history.locator('a[href="'+old+'"]').click();
  assert.equal(new URL(page.url()).pathname,old);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));
 }finally{await context.close();}
}
