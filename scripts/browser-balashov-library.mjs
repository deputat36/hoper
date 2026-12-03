import assert from 'node:assert/strict';

export async function checkBalashovLibrary(browser, base, width){
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,ignoreHTTPSErrors:true,locale:'ru-RU'});
 try {
  await ctx.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await ctx.newPage();
  const id='balashov-koleso-vremeni',path='/mesta/'+id+'/';
  await page.goto(base+'/poisk/?q='+encodeURIComponent('Колесо времени'));
  await page.locator('#portal-results a[href="'+path+'"]').click();
  assert.equal(new URL(page.url()).pathname,path);
  const card=page.locator('.place-visit');
  assert.match(await card.innerText(),/Переулок Гагарина, 2/);
  assert.match(await card.innerText(),/Точный вход.*не установлены/);
  await card.locator('[data-guide-trip="'+id+'"]').click();
  await page.goto(base+'/#planner');
  const stop=page.locator('.trip-stop-name[href="'+path+'"]');
  await stop.waitFor();
  assert.match(await stop.locator('..').innerText(),/Точная метка неизвестна/);
  assert(await page.locator('#trip-directions').isHidden());
  await page.locator('#trip-save-open').click();
  await page.locator('#trip-library-name').fill('Балашов');
  await page.locator('#trip-library-name').press('Enter');
  const saved=page.locator('#trip-library-list [data-library-action="open"]');
  await saved.waitFor();
  await page.locator('#trip-library-new').click();
  await page.reload();
  await page.locator('#trip-library-open').click();
  await saved.click();
  await page.locator('#trip-library-close').click();
  await stop.waitFor();
  await page.goto(base+'/?place='+id);
  await page.locator('#detail[open]').waitFor();
  assert.match(await page.locator('#detail').innerText(),/Переулок Гагарина, 2/);
  const mapUrl=await page.locator('#detail a[href^="https://yandex.ru/maps/"]').getAttribute('href');
  assert.equal(new URL(mapUrl).searchParams.get('text'),'Балашов, Саратовская область');
  await page.goto(base+'/?q='+encodeURIComponent('Колесо времени')+'#catalog');
  const result=page.locator('#card-grid .place-card').filter({has:page.locator('h3 a[href="'+path+'"]')});
  await result.waitFor();
  assert.equal(await result.locator('[data-focus-map]').count(),0);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));
 }finally{await ctx.close();}
}
